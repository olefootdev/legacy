"""Atlas de fios do cabelo (cabelo2): o Blender renderiza tufos de fios DE VERDADE (curvas 3D, luz e sombra entre os fios)
e a engine usa como textura das lâminas. Substitui o atlas desenhado em código (texturaDeFio em rostoDigital.ts).

  blender -b -P scripts/digitalizar/atlas_cabelo.py -- SAIDA.png [lado=2048] [amostras=48]

Grade 8 × 2 (cada célula = 10 mm × 40 mm do mundo, raiz EMBAIXO, ponta em cima):
  colunas 0–1  crespo 4C  (mola fechada, raio ~0,5 mm)   ← afro, black power, crespo curto
  colunas 2–3  cacheado 3C (cachos de ~1,5 mm)
  colunas 4–5  ondulado    (onda larga: cabelo médio, o do jogador real)
  colunas 6–7  liso        (corte curto, franja, laterais)
  linha de baixo = tufo cheio (miolo do cabelo); linha de cima = tufo ralo (borda, linha do cabelo, contorno)
Saída RGBA: RGB = claro/escuro do fio (branco a cinza, o shader tinge com a cor do jogador), A = recorte.
Fios em branco: a cor real vem da engine (igual hoje: cor × atlas).
"""
import math
import random
import sys

import bpy

a = sys.argv[sys.argv.index('--') + 1:]
SAIDA = a[0]
LADO = int(a[1]) if len(a) > 1 else 2048
AMOSTRAS = int(a[2]) if len(a) > 2 else 48
CW, CH = 0.010, 0.040              # célula em metros
COL, LIN = 8, 2

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
rd = random.Random(42)

TIPOS = {  # raio da mola, passo da mola, fios no tufo cheio, comprimento (fração da célula), espalha (largura)
    'crespo':    dict(r=0.00050, passo=0.0011, n=520, onda=0.0, frizz=0.00035),
    'cacheado':  dict(r=0.0014, passo=0.0045, n=380, onda=0.0, frizz=0.00020),
    'ondulado':  dict(r=0.0, passo=0.0, n=760, onda=0.0016, frizz=0.00008),
    'liso':      dict(r=0.0, passo=0.0, n=700, onda=0.0003, frizz=0.00004),
}
ORDEM = ['crespo', 'crespo', 'cacheado', 'cacheado', 'ondulado', 'ondulado', 'liso', 'liso']


def tufo(tipo, cx, z0, cheio):
    """Um tufo = vários cachos; cada cacho = fios que giram JUNTOS (mesma fase), em volta de um eixo comum.
    Profundidade (y) espalhada: o fio de trás fica na sombra do da frente — é isso que dá volume ao atlas."""
    t = TIPOS[tipo]
    nfios = int(t['n'] * (1.0 if cheio else 0.35))
    por_cacho = {'crespo': 6, 'cacheado': 14, 'ondulado': 14, 'liso': 16}[tipo]
    saida = []
    for _ in range(max(1, nfios // por_cacho)):
        larg = CW * (0.56 if cheio else 0.66)
        ex = cx + CW / 2 + (rd.random() - 0.5) * larg
        ey = (rd.random() - 0.5) * 0.004
        comp = CH * (0.5 + 0.47 * rd.random()) * (0.85 if not cheio else 1.0)
        fase = rd.random() * 6.283
        passo = t['passo'] * (0.75 + 0.5 * rd.random())
        raio = t['r'] * (0.7 + 0.6 * rd.random())
        lado = 1 if rd.random() < 0.5 else -1
        inclina = (rd.random() - 0.5) * 0.08 + (ex - cx - CW / 2) * 3.0     # o tufo abre em leque
        for _ in range(por_cacho):
            ox, oy = (rd.random() - 0.5) * 0.0009, (rd.random() - 0.5) * 0.0009
            fdel, cdel = (rd.random() - 0.5) * 0.6, comp * (0.8 + 0.2 * rd.random())
            n = 110 if t['r'] else 40
            pts, rs = [], []
            for k in range(n):
                s = k / (n - 1)
                z = z0 + 0.0006 + cdel * s
                x = ex + ox * (1 + s) + inclina * cdel * s * s * 0.5 + t['onda'] * math.sin(s * cdel / 0.011 * 6.283 + fase + fdel)
                y = ey + oy * (1 + s)
                if raio:
                    ang = lado * s * cdel / passo * 6.283 + fase + fdel
                    rr = raio * (0.6 + 0.6 * s)        # a mola abre da raiz pra ponta
                    x += rr * math.cos(ang); y += rr * math.sin(ang)
                x += (rd.random() - 0.5) * t['frizz'] * s; y += (rd.random() - 0.5) * t['frizz'] * s
                fora = x < cx + 0.0003 or x > cx + CW - 0.0003
                pts.append((x, y, min(z, z0 + CH - 0.0004)))
                rs.append(0.0 if fora else 0.000048 * (1.0 - 0.6 * s))
            saida.append((pts, rs))
    return saida


fios = []
for c in range(COL):
    for l in range(LIN):
        fios += tufo(ORDEM[c], c * CW, l * CH, l == 0)

h = bpy.data.hair_curves.new('fios')
h.add_curves([len(p) for p, _ in fios])
pos = [v for p, _ in fios for q in p for v in q]
h.position_data.foreach_set('vector', pos)
rad = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT')
rad.data.foreach_set('value', [r for _, rs in fios for r in rs])
ob = bpy.data.objects.new('fios', h)
cena.collection.objects.link(ob)
# os fios não podem passar da célula (senão vazam pra vizinha no atlas): recorta pela altura com margem na ponta
mat = bpy.data.materials.new('fio'); mat.use_nodes = True
b = mat.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.82, 0.82, 0.82, 1)
b.inputs['Roughness'].default_value = 0.38
h.materials.append(mat)

# câmera ortográfica de frente pro plano XZ (o atlas inteiro)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(COL * CW, LIN * CH)
cam.location = (COL * CW / 2, -0.5, LIN * CH / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
cena.collection.objects.link(cam); cena.camera = cam
# luz de cima-frente (como refletor de estádio) e um pouco de ambiente
sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sol.data.energy = 3.5; sol.data.angle = math.radians(8); sol.rotation_euler = (math.radians(68), 0, math.radians(25))
cena.collection.objects.link(sol)
cena.world = bpy.data.worlds.new('w'); cena.world.use_nodes = True
cena.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.22
cena.render.engine = 'CYCLES'; cena.cycles.samples = AMOSTRAS; cena.cycles.device = 'CPU'
cena.render.film_transparent = True
cena.render.resolution_x = int(LADO * COL * CW / max(COL * CW, LIN * CH)); cena.render.resolution_y = int(LADO * LIN * CH / max(COL * CW, LIN * CH))
cena.render.image_settings.file_format = 'PNG'; cena.render.image_settings.color_mode = 'RGBA'
cena.view_settings.view_transform = 'Standard'
cena.render.filepath = SAIDA
bpy.ops.render.render(write_still=True)
print('ATLAS ok', SAIDA, cena.render.resolution_x, cena.render.resolution_y, len(fios), 'fios')
