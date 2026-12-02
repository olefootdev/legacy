"""
BARBA DO JOHN — gera o rosto SEM BARBA a partir da pintura da cabeça dele.

A cabeça comprada vem com a barba cheia pintada na textura. Pra ter níveis de barba (sem, por fazer, cheia,
cavanhaque, bigode) o jogo precisa das duas pontas: a pintura original (barba cheia) e uma versão lisa.
O shader mistura as duas por região (uniforme3d.ts, ramo `comprado_cabeca`).

A versão lisa sai daqui: a região da barba é preenchida com a pele em volta (bochecha, pescoço) e recebe de
volta o grão de pele de um trecho limpo do pescoço. Boca e narinas ficam como são; a costeleta afina até sumir.

  Blender -b --python scripts/atleta3d/barba_john.py -- public/partida3d/comprado/jogador01.glb public/partida3d/comprado/cabeca_lisa.jpg

Só numpy (o do Blender). As coordenadas são da textura 1024×1024 dele (x, y a partir do topo) — outro
modelo comprado precisa das suas.
"""
import bpy, json, os, struct, sys, tempfile
import numpy as np

a = sys.argv[sys.argv.index("--") + 1:]
GLB, SAIDA = a[0], a[1]

# ── a textura da cabeça, de dentro do GLB ─────────────────────────────────────────────────────────────
b = open(GLB, "rb").read()
jl = struct.unpack("<I", b[12:16])[0]
j = json.loads(b[20:20 + jl])
bin0 = 20 + jl + 8
mat = next(m for m in j["materials"] if m["name"].startswith("comprado_cabeca"))
im = j["images"][j["textures"][mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]]
bv = j["bufferViews"][im["bufferView"]]
tmp = os.path.join(tempfile.mkdtemp(), "cabeca.jpg")
open(tmp, "wb").write(b[bin0 + bv.get("byteOffset", 0): bin0 + bv.get("byteOffset", 0) + bv["byteLength"]])
img = bpy.data.images.load(tmp)
W, H = img.size
px = np.empty(W * H * 4, dtype=np.float32)
img.pixels.foreach_get(px)
rgb = px.reshape(H, W, 4)[::-1, :, :3].copy()          # de cima pra baixo
assert (W, H) == (1024, 1024), "coordenadas abaixo são da textura 1024 do JOHN"

# ── onde é barba ──────────────────────────────────────────────────────────────────────────────────────
# contorno (x, y): costeleta esq. → bochecha → em cima do bigode → bochecha → costeleta dir. → pescoço
CONTORNO = [(345, 545), (385, 545), (385, 585), (430, 612), (455, 601), (462, 603), (552, 603), (560, 601), (585, 612),
            (628, 585), (628, 545), (665, 545), (668, 620), (685, 650), (692, 690), (672, 765), (622, 835), (507, 855),
            (392, 835), (342, 765), (322, 690), (326, 650), (342, 620)]
LABIOS = (506, 632, 32, 12)                             # centro x, y, raio x, raio y
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def dentro_do_poligono(pts):
    d = np.zeros((H, W), dtype=bool)
    n = len(pts)
    for i in range(n):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
        if y1 == y2:
            continue
        cruza = ((y1 > yy) != (y2 > yy)) & (xx < (x2 - x1) * (yy - y1) / (y2 - y1) + x1)
        d ^= cruza
    return d

def borra(m, raio, vezes=3):
    """desfoque de caixa repetido (≈ gaussiano), separável, sem scipy"""
    m = m.astype(np.float32)
    for _ in range(vezes):
        for eixo in (0, 1):
            c = np.cumsum(np.pad(m, [(raio + 1, raio) if e == eixo else (0, 0) for e in range(m.ndim)], mode="edge"), axis=eixo)
            sl_a = [slice(None)] * m.ndim; sl_b = [slice(None)] * m.ndim
            sl_a[eixo] = slice(2 * raio + 1, None); sl_b[eixo] = slice(0, -(2 * raio + 1))
            m = (c[tuple(sl_a)] - c[tuple(sl_b)]) / (2 * raio + 1)
    return m

# SOBRANCELHAS: saem da versão lisa também (o shader afina a sobrancelha misturando com ela)
SOBR_E = [(428, 524), (445, 517), (470, 517), (496, 524), (497, 543), (483, 542), (465, 536), (440, 538), (428, 538)]
SOBR_D = [(514, 524), (540, 516), (570, 516), (597, 524), (597, 538), (580, 538), (555, 536), (532, 542), (514, 543)]
casco = dentro_do_poligono(CONTORNO) | dentro_do_poligono(SOBR_E) | dentro_do_poligono(SOBR_D)
lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
elipse = lambda f: ((xx - LABIOS[0]) / (LABIOS[2] * f)) ** 2 + ((yy - LABIOS[1]) / (LABIOS[3] * f)) ** 2 < 1.0
# a boca fica: dentro da elipse, o que é claro é lábio; o fio de bigode que invade a borda sai
labios = elipse(1.0) & (lum > 0.24)   # (os valores aqui são lineares: lábio ≈ 0,3–0,5; fio < 0,15)
# o risco entre os lábios é escuro mas é boca: fecha o miolo (só no centro da elipse, longe do bigode)
labios = (borra(labios, 1, 1) > 0.5) | ((borra(labios, 3, 1) > 0.45) & elipse(0.8))
pelo = borra(lum < 0.50, 4, 1) > 0.03                    # fio, sobrancelha, narina, fundo: nunca é fonte de pele
troca = casco & ~labios
fonte = ~troca & ~pelo & ~elipse(1.5)                    # o vermelho da boca também não é fonte

# ── preenche com a pele em volta: pirâmide (puxa a média do que é conhecido, empurra pra dentro do buraco) ──
def preenche(cor, peso):
    if min(cor.shape[:2]) <= 2 or peso.min() > 0:
        return cor / np.maximum(peso[..., None], 1e-6)
    h, w = cor.shape[0] // 2 * 2, cor.shape[1] // 2 * 2
    c2 = cor[:h, :w].reshape(h // 2, 2, w // 2, 2, 3).sum(axis=(1, 3))
    p2 = peso[:h, :w].reshape(h // 2, 2, w // 2, 2).sum(axis=(1, 3))
    baixo = preenche(c2, p2)
    cima = np.repeat(np.repeat(baixo, 2, axis=0), 2, axis=1)
    cima = np.pad(cima, ((0, cor.shape[0] - h), (0, cor.shape[1] - w), (0, 0)), mode="edge")
    sai = cor / np.maximum(peso[..., None], 1e-6)
    falta = peso <= 0
    sai[falta] = cima[falta]
    return sai

liso = preenche(rgb * fonte[..., None], fonte.astype(np.float32))
# alisa os degraus da pirâmide só onde foi inventado (a fonte fica fixa)
for _ in range(1500):
    m = (np.roll(liso, 1, 0) + np.roll(liso, -1, 0) + np.roll(liso, 1, 1) + np.roll(liso, -1, 1)) / 4
    liso = np.where(fonte[..., None], rgb, m)
liso = np.stack([borra(liso[..., c], 4, 2) for c in range(3)], axis=-1)

# ── grão de pele: o que sobra de um trecho limpo do pescoço depois de tirar o desfoque, repetido espelhado ──
gx0, gy0, gw, gh = 440, 872, 128, 64
trecho = rgb[gy0:gy0 + gh, gx0:gx0 + gw]
grao = trecho - np.stack([borra(trecho[..., c], 5, 2) for c in range(3)], axis=-1)
ladrilho = np.concatenate([np.concatenate([grao, grao[:, ::-1]], axis=1), np.concatenate([grao[::-1], grao[::-1, ::-1]], axis=1)], axis=0)
reps = (H // ladrilho.shape[0] + 1, W // ladrilho.shape[1] + 1, 1)
liso = np.clip(liso + np.tile(ladrilho, reps)[:H, :W] * 1.0, 0, 1)

# ── mistura: borda macia; a costeleta afina de cima (y 545) pra baixo em 3 cm de textura ──
alfa = np.clip(borra(troca, 4, 2) * 1.6 - 0.3, 0, 1) * (~labios | True)
alfa = np.minimum(alfa, 1 - np.clip(borra(labios, 1, 1) * 1.15, 0, 1))
costeleta = (xx < 392) | (xx > 622)
alfa = np.where(costeleta, alfa * np.clip((yy - 548) / 34, 0, 1), alfa)
final = rgb * (1 - alfa[..., None]) + liso * alfa[..., None]

sai = np.concatenate([final[::-1], np.ones((H, W, 1), dtype=np.float32)], axis=-1).astype(np.float32)
novo = bpy.data.images.new("cabeca_lisa", W, H, alpha=False)
novo.pixels.foreach_set(sai.ravel())
os.makedirs(os.path.dirname(os.path.abspath(SAIDA)), exist_ok=True)
novo.filepath_raw = os.path.abspath(SAIDA)
novo.file_format = "JPEG"
novo.save(quality=90)
print("BARBA OK", SAIDA, os.path.getsize(SAIDA) // 1024, "KB | trocados", int(troca.sum()), "px")
