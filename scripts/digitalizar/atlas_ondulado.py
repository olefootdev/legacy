"""Atlas de mechas onduladas finas (cabelo3.py, atlas 2) — 8 colunas, cada uma uma mecha de ~45 fios.

O atlas procedural de antes (rostoDigital.ts texturaDeFio: 26 fios grossos de 2,4 px em 512) lia "riscado" de
perto. Aqui: 1024² desenhado a 2× (anti-serrilhado), fios de 1–1,6 px que ondulam (amplitude cresce até a ponta),
afinam e se espalham na ponta, claro/escuro por fio (alguns bem claros = reflexo) e raiz mais escura.
RGB = claro/escuro (a cor vem do material), alfa = recorte. Linha 0 = raiz (carregar com flipY = false).

  python scripts/digitalizar/atlas_ondulado.py [SAIDA.png]
"""
import sys

import numpy as np
from PIL import Image

L, S = 1024, 2                 # lado final e supersample
N = L * S; C = N // 8
rng = np.random.default_rng(42)
cor = np.zeros((N, N), np.float32); alfa = np.zeros((N, N), np.float32)


def disco(x, y, r, v):
    x0, x1 = int(x - r - 1), int(x + r + 2); y0, y1 = int(y - r - 1), int(y + r + 2)
    x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(N, x1), min(N, y1)
    if x0 >= x1 or y0 >= y1: return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    a = np.clip(r + 0.5 - np.hypot(xx - x, yy - y), 0, 1)
    m = a > alfa[y0:y1, x0:x1]
    cor[y0:y1, x0:x1][m] = v
    alfa[y0:y1, x0:x1] = np.maximum(alfa[y0:y1, x0:x1], a)


for c in range(8):
    onda = rng.uniform(1.4, 2.6); amp0 = rng.uniform(5, 11) * S; fase0 = rng.uniform(0, 6.28)
    for k in range(46):
        cx = c * C + C / 2 + rng.normal(0, C * 0.17)
        fim = N * rng.uniform(0.72, 1.0)
        amp = amp0 * rng.uniform(0.8, 1.2); ph = fase0 + rng.normal(0, 0.5)
        abre = rng.normal(0, C * 0.06)                       # a ponta se espalha um pouco
        v = rng.uniform(0.45, 0.85)
        if rng.random() < 0.18: v = rng.uniform(0.9, 1.0)   # fio de reflexo
        r0 = rng.uniform(0.55, 0.85) * S
        passos = int(fim / (0.6 * S))
        for i in range(passos):
            t = i / passos
            y = t * fim
            x = cx + np.sin(t * onda * 6.283 + ph) * amp * (0.25 + 0.75 * t) + abre * t * t
            x = min(c * C + C - 3 * S, max(c * C + 3 * S, x))
            disco(x, y, r0 * (1 - 0.45 * t), v * (0.62 + 0.38 * min(1.0, t * 2.2)))

# fundo com a cor média (sem borda clara nos níveis menores) + reduz pro tamanho final com alfa pré-multiplicado
media = float((cor * alfa).sum() / max(1.0, alfa.sum()))
pm = cor * alfa + media * (1 - alfa)
img = np.dstack([pm, pm, pm, alfa])
out = Image.fromarray(np.clip(img * 255, 0, 255).astype(np.uint8), 'RGBA').resize((L, L), Image.LANCZOS)
saida = sys.argv[1] if len(sys.argv) > 1 else 'public/partida3d/comprado/digital/atlas_ondulado.png'
out.save(saida)
print('atlas', saida, 'cobertura', round(float(alfa.mean()), 3))
