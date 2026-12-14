"""Ajuste fino da cabeça JOHN sobre a cabeça reconstruída do UIKA, vértice por vértice (rosto de jogador real).

O e5 deforma o JOHN por 468 pontos e pinta a foto: acerta proporção, mas entre os pontos manda o volume do JOHN
(testa, osso da sobrancelha, maçã, queixo, ponta do nariz) — a semelhança trava. Aqui cada vértice do rosto encosta
na superfície real da pessoa (cabeça do UIKA, saída do splat_malha.py), mantendo a topologia/UV do JOHN (a pele
do e5 continua valendo).

  1) blender -b -P scripts/digitalizar/ajustar_uika.py -- obj PASTA ID SAIDA.obj
       a cabeça JOHN do jogador (PASTA/forma_ID.bin + tex_ID.png) em OBJ, pro uika_marcos.py medir os 468 pontos
  2) uika_marcos.py (frente + pontos) na cabeça JOHN e na do UIKA → dois JSON de pontos (mm)
  3) blender -b -P scripts/digitalizar/ajustar_uika.py -- ajustar PASTA ID UIKA.obj PONTOS_JOHN.json PONTOS_UIKA.json [FORCA]
       alinha (semelhança pelos pontos estáveis), projeta cada vértice do rosto na superfície do UIKA pela normal,
       suaviza o deslocamento na malha e reescreve PASTA/forma_ID.bin e normal_ID.bin (guarda *_e5.bin na 1ª vez)
"""
import json
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index('--') + 1:]
modo, pasta, id_ = a[0], a[1], a[2]
GLB = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'partida3d', 'comprado', 'jogador01.glb')


def cabeca_john():
    b = open(GLB, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n]); binc = b[20 + n + 8:]

    def ler(ai):
        ac = j['accessors'][ai]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[ac['type']]; v = j['bufferViews'][ac['bufferView']]
        tp = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[ac['componentType']]
        return np.frombuffer(binc, tp, ac['count'] * k, v.get('byteOffset', 0) + ac.get('byteOffset', 0)).reshape(-1, k)
    for m in j['meshes']:
        if 'f_idade_p' in ((m.get('extras') or {}).get('targetNames') or []):
            pr = m['primitives'][0]
            return ler(pr['attributes']['TEXCOORD_0']).astype(float), ler(pr['indices']).ravel().reshape(-1, 3)


def normais(P, T):
    chave = np.round(P / 1e-5).astype(np.int64)
    _, grupo = np.unique(chave, axis=0, return_inverse=True); grupo = grupo.ravel()
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    G = np.zeros((grupo.max() + 1, 3))
    for k in range(3): np.add.at(G, grupo[T[:, k]], fn)
    N = G[grupo]
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12), grupo


UV, T = cabeca_john()
forma_e5 = f'{pasta}/forma_{id_}_e5.bin'
P = np.fromfile(forma_e5 if os.path.exists(forma_e5) else f'{pasta}/forma_{id_}.bin', '<f4').reshape(-1, 3).astype(float)

if modo == 'obj':
    saida = a[3]; base = os.path.splitext(saida)[0]
    with open(base + '.mtl', 'w') as f:
        f.write(f'newmtl pele\nmap_Kd {os.path.abspath(pasta)}/tex_{id_}.png\n')
    with open(saida, 'w') as f:
        f.write(f'mtllib {os.path.basename(base)}.mtl\nusemtl pele\n')
        for p in P: f.write(f'v {p[0]:.6f} {p[1]:.6f} {p[2]:.6f}\n')
        for u in UV: f.write(f'vt {u[0]:.6f} {1 - u[1]:.6f}\n')
        for t in T + 1: f.write(f'f {t[0]}/{t[0]} {t[1]}/{t[1]} {t[2]}/{t[2]}\n')
    print('obj', saida, len(P))
    sys.exit(0)

# ---- ajustar ----
uika_obj, pj, pu = a[3], a[4], a[5]; forca = float(a[6]) if len(a) > 6 else 1.0
LJ = np.array(json.load(open(pj))) / 1000; LU = np.array(json.load(open(pu))) / 1000
# semelhança UIKA → JOHN pelos pontos estáveis (cantos dos olhos, nariz, sobrancelha, queixo, boca, maçãs)
EST = [33, 133, 362, 263, 1, 168, 6, 4, 105, 334, 152, 61, 291, 234, 454, 172, 397, 10]
A, B = LU[EST], LJ[EST]
ma, mb = A.mean(0), B.mean(0); A0, B0 = A - ma, B - mb
U_, S_, Vt = np.linalg.svd(B0.T @ A0); D = np.diag([1, 1, np.sign(np.linalg.det(U_ @ Vt))])
R = U_ @ D @ Vt; s = (S_ * np.diag(D)).sum() / (A0 ** 2).sum(); t = mb - s * R @ ma
f = lambda X: (s * (R @ X.T)).T + t
print('erro dos pontos depois de alinhar (mm):', round(float(np.linalg.norm(f(A) - B, axis=1).mean() * 1000), 2), 'escala', round(float(s), 4))

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.wm.obj_import(filepath=uika_obj)
m = next(o for o in bpy.data.objects if o.type == 'MESH')
Vu = np.array([tuple(m.matrix_world @ v.co) for v in m.data.vertices])
Vu = np.stack([Vu[:, 0], Vu[:, 2], -Vu[:, 1]], 1)       # Blender (Z em cima) → OBJ (Y em cima)
Vu = f(Vu)
bvh = BVHTree.FromPolygons([Vector(v) for v in Vu], [list(p.vertices) for p in m.data.polygons])

N, grupo = normais(P, T)
# região do rosto: da linha da sobrancelha (+1,2 cm, o resto o cabelo do UIKA esconde) até o queixo, na frente das orelhas
ys, yq = LJ[[105, 334], 1].mean() + 0.012, LJ[152, 1] - 0.008
zo = LJ[[234, 454], 2].mean() - 0.006
sm = lambda a_, b_, x: np.clip((x - a_) / (b_ - a_), 0, 1) ** 2 * (3 - 2 * np.clip((x - a_) / (b_ - a_), 0, 1))
w = sm(ys + 0.012, ys, P[:, 1]) * sm(yq - 0.012, yq, P[:, 1]) * sm(zo - 0.01, zo + 0.004, P[:, 2])
# laterais: na reconstrução o cabelo cai do lado do rosto até a mandíbula — ali a superfície é cabelo, não pele
cx = LJ[168, 0]
w *= sm(0.058, 0.046, np.abs(P[:, 0] - cx))
# olho: pálpebra pode, globo não (o UIKA vê o olho como superfície lisa)
for c in (LJ[[33, 133]].mean(0), LJ[[362, 263]].mean(0)):
    d = np.linalg.norm(P - c, axis=1); w *= 0.35 + 0.65 * sm(0.006, 0.014, d)

dn = np.zeros(len(P))
ok = 0
for i in np.where(w > 0.01)[0]:
    p, n = Vector(P[i]), Vector(N[i])
    melhor = None
    for sinal in (1, -1):
        h = bvh.ray_cast(p - n * 0.0005 * sinal, n * sinal, 0.012)
        if h[0] is not None:
            dd = (h[0] - p).dot(n)
            if melhor is None or abs(dd) < abs(melhor): melhor = dd
    if melhor is not None and abs(melhor) < 0.010:
        dn[i] = melhor; ok += 1
    else:
        w[i] = 0
print('vértices do rosto projetados:', ok)

# suaviza o deslocamento na malha soldada (vizinhos por aresta), média ponderada pelo peso
ng = grupo.max() + 1
Dg = np.zeros(ng); Wg = np.zeros(ng)
np.add.at(Dg, grupo, dn * w); np.add.at(Wg, grupo, w); cont = np.bincount(grupo, minlength=ng)
Dg /= np.maximum(cont, 1); Wg /= np.maximum(cont, 1)
viz = [set() for _ in range(ng)]
for tri in grupo[T]:
    for p_, q_ in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
        if p_ != q_: viz[p_].add(q_); viz[q_].add(p_)
viz = [np.array(sorted(v)) for v in viz]
for _ in range(6):
    Dg = np.array([0.5 * Dg[k] + 0.5 * (Dg[v].mean() if len(v) else Dg[k]) for k, v in enumerate(viz)])
    Wg = np.array([0.5 * Wg[k] + 0.5 * (Wg[v].mean() if len(v) else Wg[k]) for k, v in enumerate(viz)])
desl = np.where(Wg > 1e-4, Dg / np.maximum(Wg, 1e-4), 0) * np.clip(Wg * 1.6, 0, 1)
Pn = P + N * (desl[grupo] * forca)[:, None]
print('deslocamento (mm): médio', round(float(np.abs(desl).mean() * 1000), 2), 'máx', round(float(np.abs(desl).max() * 1000), 2))

for nome in ('forma', 'normal'):
    orig = f'{pasta}/{nome}_{id_}_e5.bin'
    if not os.path.exists(orig): os.replace(f'{pasta}/{nome}_{id_}.bin', orig)
Pn.astype('<f4').tofile(f'{pasta}/forma_{id_}.bin')
normais(Pn, T)[0].astype('<f4').tofile(f'{pasta}/normal_{id_}.bin')
print('ajustado', pasta, id_)
