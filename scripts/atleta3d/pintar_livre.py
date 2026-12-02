"""Pinta a cabeça do corpo livre (depois da 1ª passada de corpo_livre.py): blender -b --python scripts/atleta3d/pintar_livre.py -- $T
Entra pintura.npz/json; sai cabeca_cheia/cabeca_lisa (2048 .png e 1024 .jpg) e corpo.jpg. Pele: MakeHuman CC0; o resto é conta."""
import bpy, sys, os, json, math
import numpy as np
T = sys.argv[sys.argv.index("--") + 1]
J = json.load(open(T + "/pintura.json"))
Z = np.load(T + "/pintura.npz")
pos, nor, cor, sobr = Z["pos"], Z["nor"], Z["cor"].astype(np.float64), Z["sobr"]
L = pos.shape[0]
E, RO, BZ, TOPO, NAR, CY = J["E"], J["RO"], J["boca"], J["topo"], J["nariz"], J["cy"]
ok = ~np.isnan(pos[..., 0])
X, Y, H = [np.where(ok, pos[..., k], 0).astype(np.float64) for k in (0, 1, 2)]
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(7)
lum = lambda c: (c * np.array([0.299, 0.587, 0.114])).sum(-1)


def ruido(passo, s):
    g = np.random.default_rng(s).random((L // passo + 3, L // passo + 3))
    y, x = np.mgrid[0:L, 0:L] / passo
    iy, ix = y.astype(int), x.astype(int)
    fy, fx = y - iy, x - ix
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    return (g[iy, ix] * (1 - fx) + g[iy, ix + 1] * fx) * (1 - fy) + (g[iy + 1, ix] * (1 - fx) + g[iy + 1, ix + 1] * fx) * fy


def borra(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(a, [(r + 1, r) if k == ax else (0, 0) for k in range(a.ndim)], mode="edge"), axis=ax)
        s = [slice(None)] * a.ndim
        s2 = list(s)
        s[ax], s2[ax] = slice(2 * r + 1, None), slice(0, -2 * r - 1)
        a = (c[tuple(s)] - c[tuple(s2)]) / (2 * r + 1)
    return a


# tom: a pele do MakeHuman levada ao tom-base em que os tons da fábrica foram calibrados
ALVO = lin(np.array([236, 172, 142]) / 255)
bochecha = ok & (np.abs(H - (E[2] - 0.04)) < 0.02) & (np.abs(np.abs(X) - 0.04) < 0.015) & (Y < CY)
ganho = ALVO / np.median(cor[bochecha], axis=0)
print("PINTA ganho", ganho, "tom", np.median(cor[bochecha], axis=0))
pele = cor * ganho
u = (H - E[2]) / (E[2] - BZ)          # 0 = olho, −1 = boca
az = np.arctan2(np.abs(X), -(Y - CY))
frente = Y < CY
# o raspado pintado na pele do pacote sai: o couro vira pele lisa (o cabelo é nosso)
media = np.median(pele[ok & frente & (np.abs(X) < 0.05) & (H > E[2] + 0.025) & (H < E[2] + 0.045)], axis=0)
grao = 0.92 + 0.10 * ruido(3, 1) + 0.06 * ruido(9, 2)
k = np.maximum(sm(0.55, 0.85, u), sm(1.35, 1.6, az) * sm(-1.3, -0.9, u))[..., None]
orelha = (np.abs(X) > 0.068) & (H > E[2] - 0.055) & (H < E[2] + 0.02)
k = k * (1 - orelha[..., None])
liso = media * grao[..., None]
pele = pele * (1 - k) + liso * k
# boca: a cor do lábio do pacote (rosa forte) baixa pra lábio de homem
sat = np.clip((pele[..., 0] - pele[..., 2] * 1.0) / np.maximum(pele[..., 0], 1e-4), 0, 1)
lab = (np.abs(H - BZ) < 0.016) & (np.abs(X) < 0.036) & frente
w = sm(0.0, 1.0, 1 - np.clip(np.abs(X) / 0.036, 0, 1)) * lab
pele *= 1 - (w * 0.18)[..., None] * np.array([0.6, 0.4, 0.5])
# calor: orelha, nariz, bochecha; sombra do olho e do queixo
pele *= 1 + (0.10 * orelha)[..., None] * np.array([1, -0.2, -0.3])
d = np.hypot((np.abs(X) - E[0]) / 0.026, (H - E[2] + 0.002) / 0.017)
pele *= 1 - 0.16 * ((1 - sm(0.4, 1.5, d)) * frente)[..., None]
pele *= 1 - 0.28 * (sm(BZ - 0.045, BZ - 0.075, H) * (1 - sm(BZ - 0.10, BZ - 0.16, H)) * frente)[..., None]
def mancha(x0, h0, rx, rh, f, lado=True):
    global pele
    q = np.exp(-(((np.abs(X) if lado else X) - x0) / rx) ** 2 - ((H - h0) / rh) ** 2) * frente
    pele = pele * (1 - f * q)[..., None]


DZ = E[2] - BZ
mancha(0.017, E[2] - 0.60 * DZ, 0.006, 0.006, 0.30)      # asa do nariz
mancha(0.028, E[2] - 0.74 * DZ, 0.008, 0.016, 0.16)      # sulco
mancha(0.012, E[2] - 0.05 * DZ, 0.007, 0.016, 0.20)      # raiz do nariz
mancha(0.062, E[2] - 0.62 * DZ, 0.018, 0.018, 0.20)      # abaixo da maçã
mancha(0.072, E[2] + 0.028, 0.012, 0.024, 0.16)          # têmpora
mancha(0.0, BZ - 0.017, 0.016, 0.005, 0.26, False)       # abaixo do lábio
mancha(0.0, BZ + 0.0, 0.026, 0.0012, 0.55, False)        # entre os lábios
mancha(E[0], E[2] - 0.016, 0.017, 0.006, 0.14)           # olheira
mancha(E[0], E[2] + 0.012, 0.020, 0.005, 0.18)           # dobra da pálpebra
mancha(0.040, E[2] - 0.36 * DZ, 0.014, 0.010, -0.07)     # luz da maçã
mancha(0.0, E[2] - 0.35 * DZ, 0.005, 0.022, -0.08, False)
pele = pele * (0.955 + 0.06 * ruido(2, 31) + 0.04 * ruido(60, 32))[..., None]
# ── olho ──
for s in (1, -1):
    B = np.array(J["borda"][str(s)])
    c = B.mean(0)
    B = B[np.argsort(np.arctan2(B[:, 2] - c[2], B[:, 0] - c[0]))]
    m = ok & (np.abs(X - s * E[0]) < 0.03) & (np.abs(H - E[2]) < 0.02) & (Y < E[1])
    x, z = X[m], H[m]
    din = np.zeros(len(x), bool)
    dist = np.full(len(x), 9.0)
    for i in range(len(B)):
        a, b = B[i, [0, 2]], B[(i + 1) % len(B), [0, 2]]
        cz = (a[1] > z) != (b[1] > z)
        din ^= cz & (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
        e = b - a
        t = np.clip(((x - a[0]) * e[0] + (z - a[1]) * e[1]) / (e @ e + 1e-12), 0, 1)
        dist = np.minimum(dist, np.hypot(x - a[0] - t * e[0], z - a[1] - t * e[1]))
    r = np.hypot(x - s * E[0], z - E[2])
    RI = 0.0064
    an = np.arctan2(z - E[2], x)
    branco = np.array([0.50, 0.46, 0.43]) * (1 - 0.35 * sm(0.0, 1.0, (np.abs(x - s * E[0]) - RI) / 0.012))[:, None]
    iris = np.array([0.075, 0.034, 0.014]) * (0.55 + 0.9 * sm(0.35, 0.85, r / RI))[:, None] * (0.85 + 0.3 * np.sin(an * 40) ** 2)[:, None]
    ol = branco
    wi = (1 - sm(RI - 0.0006, RI + 0.0005, r))[:, None]
    ol = ol * (1 - wi) + iris * wi
    ol *= 1 - 0.6 * ((sm(RI - 0.0016, RI - 0.0002, r)) * (1 - sm(RI, RI + 0.0008, r)))[:, None]
    wp = (1 - sm(0.0024, 0.0031, r))[:, None]
    ol = ol * (1 - wp) + 0.004 * wp
    br = (1 - sm(0.0006, 0.0015, np.hypot(x - s * E[0] - 0.0018, z - E[2] - 0.0022)))[:, None]
    ol = ol * (1 - br) + 0.75 * br
    cima = sm(-0.002, 0.004, z - c[2])
    sombra = 1 - 0.62 * (1 - sm(0.0, 0.0042, dist)) * cima - 0.25 * (1 - sm(0, 0.0022, dist))
    ol = ol * sombra[:, None]
    p = pele[m]
    # linha dos cílios: escura em cima, leve embaixo
    cil = np.where(din, 1 - sm(0.0002, 0.0012, dist), 1 - sm(0.0002, 0.0019, dist)) * (0.35 + 0.6 * cima)
    p = np.where(din[:, None], ol, p) * (1 - cil[:, None] * 0.93)
    pele[m] = p
pelo = np.array([0.013, 0.0095, 0.0075])
# ── sobrancelha ──
sb = borra(sobr.astype(np.float64), 2)
fio_s = 0.6 + 0.8 * ruido(3, 5)
ws = np.clip(sb * 1.9 * (0.75 + 0.5 * ruido(3, 5)), 0, 0.95)[..., None]
# ── raspado: linha do cabelo por ângulo ──
PT = [(0, .56), (.38, .58), (.60, .54), (.74, .44), (.86, .18), (.98, -.06), (1.10, -.36), (1.24, -.44), (1.36, -.30), (1.46, -.06), (1.58, .12), (1.80, .10), (1.95, -.16), (2.12, -.46), (2.4, -.66), (2.75, -.74), (3.2, -.78)]
lh = np.interp(az, [p[0] for p in PT], [p[1] for p in PT]) + 0.07 * (ruido(34, 8) - 0.5) + 0.05 * (ruido(9, 9) - 0.5)
g = 0.75 + 0.5 * ruido(3, 10)
cab = sm(-0.09, 0.10, u - lh) * (0.72 + 0.28 * sm(-0.4, 0.5, u))
dentro_or = (np.abs(X) > 0.071) & (H > E[2] - 0.06) & (H < E[2] + 0.012) & (Y > CY - 0.028) & (Y < CY + 0.028)
dentro_or = dentro_or | ((np.abs(X) > 0.082) & (H > E[2] - 0.07) & (H < E[2] + 0.03))
dentro_or = np.clip(borra(dentro_or.astype(np.float64), 8), 0, 1)
cab *= 1 - dentro_or
# ── barba cheia: costeleta, maxilar, queixo, bigode ──
ax = np.abs(X)
linha_b = np.interp(az, [0, .25, .45, .75, 1.0, 1.25, 1.5], [-.60, -.62, -.84, -.78, -.50, -.20, .0])
barba = sm(0.10, -0.14, u - linha_b + 0.10 * (ruido(22, 21) - 0.5)) * (1 - sm(1.22, 1.46, az)) * sm(-2.2, -1.65, u)
bigode = np.exp(-((u + 0.69) / 0.13) ** 4) * (1 - sm(0.026, 0.034, ax)) * frente
labio = (1 - sm(0.75, 1.1, np.hypot(X / 0.027, (H - BZ) / 0.0095))) * frente
mosca = 1 - 0.75 * np.exp(-((u + 1.33) / 0.10) ** 2) * sm(0.006, 0.012, ax) * (1 - sm(0.018, 0.030, ax))
barba = np.clip(np.maximum(barba * mosca, bigode) * (1 - labio), 0, 1) * frente * (1 - dentro_or)
barba = barba * np.clip(0.60 + 0.50 * ruido(3, 11) + 0.25 * (ruido(13, 12) - 0.5), 0, 1) * 0.93


def mist(b, w, c):
    return b * (1 - w[..., None]) + c * w[..., None]


def pinta(com_barba, so):
    o = pele * (1 - ws * so) + pelo * ws * so * fio_s[..., None]
    hh = np.clip(cab * (0.90 + 0.22 * ruido(4, 14)), 0, 0.985)
    o = mist(o, hh, pelo * g[..., None])
    if com_barba:
        o = mist(o, np.clip(barba, 0, 0.94), pelo * (0.7 + 0.6 * ruido(3, 13))[..., None])
    o[~ok] = media * 0.8
    return np.clip(srgb(o), 0, 1)


def grava(a, nome, lado, fmt):
    q = a
    if lado != a.shape[0]:
        f = a.shape[0] // lado
        q = srgb(lin(a).reshape(lado, f, lado, f, 3).mean((1, 3)))
    im = bpy.data.images.new(nome, q.shape[1], q.shape[0])
    px = np.ones((q.shape[0], q.shape[1], 4), np.float32)
    px[..., :3] = q[::-1]
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw, im.file_format = f"{T}/{nome}", fmt
    sc = bpy.context.scene
    sc.render.image_settings.quality = 90
    im.save(quality=90) if fmt == "JPEG" else im.save()


for nome, b, so in (("cabeca_cheia", True, 1.0), ("cabeca_lisa", False, 0.8)):
    a = pinta(b, so)
    grava(a, nome + ".png", L, "PNG")
    grava(a, nome + ".jpg", 1024, "JPEG")
np.save(T + "/media.npy", media)
# corpo: a mesma pele, no mesmo tom
PELE_PNG = os.path.expanduser("~/Library/Application Support/Blender/4.5/extensions/.user/user_default/mpfb/data/skins/young_caucasian_male/young_lightskinned_male_diffuse.png")
im = bpy.data.images.load(PELE_PNG)
w_, h_ = im.size
q = np.array(im.pixels[:], np.float64).reshape(h_, w_, -1)[::-1, :, :3]
q = np.clip(srgb(lin(q) * ganho), 0, 1)
grava(q, "corpo.jpg", 1024, "JPEG")
print("PINTA ok", w_, h_)
