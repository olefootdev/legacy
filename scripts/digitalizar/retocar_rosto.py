"""Retoque da textura do rosto (tex_ID.png do e5, 2048, UV do JOHN) — traz os traços da foto à tona sem sujar.

O e5 projeta a foto na cabeça; o que vem junto e não é o rosto da pessoa estraga a semelhança:
  - um olho mais fechado que o outro (a projeção pega a pálpebra de um ângulo pior) → OLHO: espelha o olho bom
    (com a sobrancelha) pro outro lado, com borda suave;
  - fios da franja pintados na testa e na sobrancelha → FIOS: fechamento (max→min) tira linha escura fina;
  - pele marcada/manchada (grão da foto ampliado + sombra) → PELE: separação de frequências, tira parte do grão e
    das manchas médias e preserva os traços (olhos, sobrancelhas, nariz, boca ficam fora da máscara);
  - sobrancelha pesada (fecha o olhar) → SOBR: clareia parte do escuro da sobrancelha em direção à pele em volta;
  - íris sem cor → IRIS: tinge a íris (centros em corpoBase.IRIS_NA_TEXTURA) mantendo o claro/escuro.

  python scripts/digitalizar/retocar_rosto.py PASTA ID [--olho e|d] [--pele 0.55] [--sobr 0.35] [--iris R,G,B] [--fios 1]
  (guarda o original em PASTA/tex_ID_e5.png na 1ª vez e sempre parte dele)
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageFilter

IRIS = {'e': (462.9, 551.9), 'd': (551.6, 551.9)}   # em 1024 (src/partida3d/corpoBase.ts IRIS_NA_TEXTURA)


def borrar(a, r):
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float)


def caixa(h, w, x0, y0, x1, y1, pena):
    """Máscara 0–1 de um retângulo com borda suave (pena em px)."""
    yy, xx = np.mgrid[0:h, 0:w]
    dx = np.minimum(xx - x0, x1 - xx) / pena; dy = np.minimum(yy - y0, y1 - yy) / pena
    return np.clip(np.minimum(dx, dy), 0, 1)


def elipse(h, w, cx, cy, rx, ry, pena):
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return np.clip((1 - d) * min(rx, ry) / pena, 0, 1)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('pasta'); ap.add_argument('id')
    ap.add_argument('--olho', choices=['e', 'd'], help='olho BOM na textura (e = lado esquerdo da imagem): copia pro outro')
    ap.add_argument('--pele', type=float, default=0.55); ap.add_argument('--sobr', type=float, default=0.35)
    ap.add_argument('--iris', default=''); ap.add_argument('--fios', type=int, default=1)
    a = ap.parse_args()
    arq = f'{a.pasta}/tex_{a.id}.png'; orig = f'{a.pasta}/tex_{a.id}_e5.png'
    if not os.path.exists(orig):
        os.replace(arq, orig)
    im = Image.open(orig); alfa = im.getchannel('A') if im.mode == 'RGBA' else None
    T = np.asarray(im.convert('RGB'), float); H, W = T.shape[:2]; k = W / 1024
    (ex, ey), (dx, dy) = [(x * k, y * k) for x, y in (IRIS['e'], IRIS['d'])]
    meio = (ex + dx) / 2; oy = (ey + dy) / 2; io = dx - ex           # distância entre as íris na textura

    # 1) OLHO: espelha a região olho+sobrancelha do lado bom pro outro (pena larga: emenda some na pele)
    if a.olho:
        bom_x = ex if a.olho == 'e' else dx; ruim_x = dx if a.olho == 'e' else ex
        esp = T[:, ::-1].copy()                                        # espelho no meio da imagem
        desloc = int(round(2 * meio - (W - 1)))                       # alinha o espelho ao eixo do rosto
        esp = np.roll(esp, desloc, axis=1)
        m = elipse(H, W, ruim_x, oy - 0.20 * io, 0.62 * io, 0.62 * io, 0.22 * io)[..., None]
        # o lado ruim recebe o bom com o tom do ruim (iluminação diferente: casa a média local)
        bm, rm = borrar(esp, 25), borrar(T, 25)
        T = T * (1 - m) + (esp - bm + rm) * m

    # máscara dos traços (fica fora do alisamento): olhos, sobrancelhas, narinas, boca
    tr = np.zeros((H, W))
    for cx in (ex, dx):
        tr = np.maximum(tr, elipse(H, W, cx, oy, 0.36 * io, 0.17 * io, 0.06 * io))          # olho
        tr = np.maximum(tr, elipse(H, W, cx, oy - 0.33 * io, 0.45 * io, 0.13 * io, 0.06 * io))   # sobrancelha
    tr = np.maximum(tr, elipse(H, W, meio, oy + 0.95 * io, 0.34 * io, 0.13 * io, 0.08 * io))      # narinas
    tr = np.maximum(tr, elipse(H, W, meio, oy + 1.55 * io, 0.62 * io, 0.22 * io, 0.08 * io))      # boca
    rosto = caixa(H, W, meio - 1.6 * io, oy - 1.4 * io, meio + 1.6 * io, oy + 2.6 * io, 0.3 * io)

    # 2) FIOS na testa: fechamento em escala de cinza (some linha escura fina, a pele fica)
    if a.fios:
        fe = Image.fromarray(np.clip(T, 0, 255).astype(np.uint8))
        r = max(3, int(round(0.03 * io)) | 1)
        fech = np.asarray(fe.filter(ImageFilter.MaxFilter(r)).filter(ImageFilter.MinFilter(r)), float)
        testa = caixa(H, W, meio - 1.3 * io, oy - 1.4 * io, meio + 1.3 * io, oy - 0.42 * io, 0.12 * io)
        sob = np.zeros((H, W))
        for cx in (ex, dx):
            sob = np.maximum(sob, elipse(H, W, cx, oy - 0.33 * io, 0.55 * io, 0.2 * io, 0.06 * io))
        mf = np.clip(testa + 0.6 * sob, 0, 1)[..., None]
        T = T * (1 - mf) + fech * mf

    # 3) PELE: grão (alta frequência) e manchas (média) reduzidos fora dos traços
    if a.pele > 0:
        b1, b2 = borrar(T, 2.0 * k), borrar(T, 9 * k)
        alta, media = T - b1, b1 - b2
        mp = (rosto * (1 - tr))[..., None]
        # mancha escura média sai mais que a clara (sombra/sujeira), o relevo claro fica
        media_n = np.where(media < 0, media * (1 - a.pele), media * (1 - 0.5 * a.pele))
        T = T * (1 - mp) + (b2 + media_n + alta * (1 - 0.7 * a.pele)) * mp

    # 4) SOBRANCELHA mais leve (o escuro vai em direção à pele de volta), olhar aberto
    if a.sobr > 0:
        pele_volta = borrar(T, 18 * k)
        for cx in (ex, dx):
            m = elipse(H, W, cx, oy - 0.33 * io, 0.46 * io, 0.14 * io, 0.07 * io)[..., None]
            esc = np.clip((pele_volta.mean(-1, keepdims=True) - T.mean(-1, keepdims=True)) / 60, 0, 1)
            T = T * (1 - m * a.sobr * esc) + pele_volta * (m * a.sobr * esc)

    # 5) ÍRIS: cor nova com o claro/escuro de antes (pupila preservada)
    if a.iris:
        cor = np.array([float(x) for x in a.iris.split(',')])
        for cx in (ex, dx):
            m = elipse(H, W, cx, oy, 6.2 * k, 6.2 * k, 1.5 * k) * (1 - elipse(H, W, cx, oy, 2.4 * k, 2.4 * k, 1.0 * k))
            lum = T.mean(-1, keepdims=True) / 128
            T = T * (1 - 0.75 * m[..., None]) + (cor * lum) * (0.75 * m[..., None])

    out = Image.fromarray(np.clip(T, 0, 255).astype(np.uint8))
    if alfa: out.putalpha(alfa)
    out.save(arq)
    print('retocado', arq)
