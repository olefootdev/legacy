"""ROSTO COMO IMAGEM (11/12/2026) — a forma 3D do rosto guardada como imagem, na mesma planta (UV) da textura.

Ideia do PRNet (position map): cada pixel guarda a posição (x, y, z) do ponto da pele que cai nele. Com forma e cor
na MESMA planta, mexer no rosto vira mexer em imagem: misturar dois rostos, pintar idade, recortar uma região
(só o nariz de um, só o queixo de outro), comparar dois rostos pixel a pixel.

  python scripts/digitalizar/rosto_imagem.py para-imagem ID   → forma_img_<ID>.png (16 bits, RGB = XYZ) + .json (escala)
  python scripts/digitalizar/rosto_imagem.py de-imagem ID     → lê a imagem de volta para os 2114 pontos e mede o erro
  python scripts/digitalizar/rosto_imagem.py misturar A B MASCARA.png SAIDA  → forma com a região branca da máscara
         vinda de B e o resto de A (máscara na planta da textura; cinza = meio a meio)

A planta (UV) e os triângulos vêm da cabeça do JOHN (comprada): tudo fica na pasta comprada, fora do git.
"""
from __future__ import annotations

import json
import os
import struct
import sys

import numpy as np
from PIL import Image

PASTA = 'public/partida3d/comprado/digital'
GLB = 'public/partida3d/comprado/jogador01.glb'
LADO = 512


def malha_do_john():
    """UV (2114×2) e triângulos da cabeça do JOHN, lidos direto do .glb (a malha com os ajustes f_*)."""
    b = open(GLB, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n])
    binc = b[20 + n + 8:]

    def ler(ai):
        a = j['accessors'][ai]; v = j['bufferViews'][a['bufferView']]
        tipo = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}[a['componentType']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        ini = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        passo = v.get('byteStride', 0)
        if passo and passo != np.dtype(tipo).itemsize * k:
            raw = np.frombuffer(binc, np.uint8, a['count'] * passo, ini).reshape(-1, passo)[:, :np.dtype(tipo).itemsize * k]
            return np.frombuffer(raw.tobytes(), '<' + tipo).reshape(a['count'], k)
        return np.frombuffer(binc, '<' + tipo, a['count'] * k, ini).reshape(a['count'], k)

    for m in j['meshes']:
        t = (m.get('extras') or {}).get('targetNames') or []
        if 'f_idade_p' in t:
            p = m['primitives'][0]
            return ler(p['attributes']['TEXCOORD_0']).astype(np.float64), ler(p['indices']).reshape(-1, 3).astype(np.int64)
    raise SystemExit('cabeça do JOHN não encontrada no glb')


def rasterizar(uv, tri, valores, lado=LADO):
    """Pinta cada triângulo na planta com os valores interpolados (baricêntrico). Devolve imagem e máscara."""
    img = np.zeros((lado, lado, valores.shape[1])); ok = np.zeros((lado, lado), bool)
    P = uv * (lado - 1)
    for a, b, c in tri:
        A, B, C = P[a], P[b], P[c]
        x0, y0 = np.floor(np.minimum(np.minimum(A, B), C)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(A, B), C)).astype(int)
        if x1 < 0 or y1 < 0 or x0 >= lado or y0 >= lado: continue
        xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, lado - 1) + 1), np.arange(max(y0, 0), min(y1, lado - 1) + 1))
        q = np.stack([xs.ravel(), ys.ravel()], 1).astype(float)
        d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
        if abs(d) < 1e-12: continue
        w0 = ((B[1] - C[1]) * (q[:, 0] - C[0]) + (C[0] - B[0]) * (q[:, 1] - C[1])) / d
        w1 = ((C[1] - A[1]) * (q[:, 0] - C[0]) + (A[0] - C[0]) * (q[:, 1] - C[1])) / d
        w2 = 1 - w0 - w1
        dentro = (w0 >= -1e-3) & (w1 >= -1e-3) & (w2 >= -1e-3)
        q, w = q[dentro].astype(int), np.stack([w0, w1, w2], 1)[dentro]
        img[q[:, 1], q[:, 0]] = w @ valores[[a, b, c]]; ok[q[:, 1], q[:, 0]] = True
    return img, ok


def amostrar(img, uv):
    """Bilinear na planta, nos pontos de UV."""
    lado = img.shape[0]; P = uv * (lado - 1)
    x0, y0 = np.floor(P[:, 0]).astype(int).clip(0, lado - 2), np.floor(P[:, 1]).astype(int).clip(0, lado - 2)
    fx, fy = (P[:, 0] - x0)[:, None], (P[:, 1] - y0)[:, None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


def forma(id_):
    return np.fromfile(os.path.join(PASTA, f'forma_{id_}.bin'), '<f4').astype(np.float64).reshape(-1, 3)


def para_imagem(id_, uv, tri):
    f = forma(id_)
    lo, hi = f.min(0) - 1e-3, f.max(0) + 1e-3
    img, ok = rasterizar(uv, tri, (f - lo) / (hi - lo))
    # borda: estica os pixels pintados 2 px para fora (a amostragem bilinear na costura não puxa preto)
    for _ in range(2):
        viz = np.zeros_like(img); cnt = np.zeros(ok.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(np.roll(ok, dy, 0), dx, 1); viz += np.roll(np.roll(img, dy, 0), dx, 1) * s[..., None]; cnt += s
        novo = ~ok & (cnt > 0); img[novo] = viz[novo] / cnt[novo][:, None]; ok |= novo
    arq = os.path.join(PASTA, f'forma_img_{id_}.png')
    # 16 bits por canal (o Pillow não grava PNG RGB de 16 bits): a imagem de verdade vai em .npy; o .png é a prévia
    np.save(arq.replace('.png', '.npy'), (img * 65535).round().astype(np.uint16))
    Image.fromarray((img * 255).round().astype(np.uint8)).save(arq)          # prévia de 8 bits (para olhar)
    json.dump({'lo': lo.tolist(), 'hi': hi.tolist(), 'lado': LADO}, open(arq.replace('.png', '.json'), 'w'))
    # pontos que a planta não guarda bem (borda/costura da UV, ~1%): vão à parte, e a ida e volta fica exata
    volta = de_imagem(id_, uv)
    ruins = np.where(np.linalg.norm(volta - f, axis=1) > 0.0005)[0]
    e = json.load(open(arq.replace('.png', '.json')))
    e['a_parte'] = {int(i): f[i].round(6).tolist() for i in ruins}
    json.dump(e, open(arq.replace('.png', '.json'), 'w'))
    return arq


def de_imagem(id_, uv):
    base = os.path.join(PASTA, f'forma_img_{id_}')
    e = json.load(open(base + '.json'))
    img = np.load(base + '.npy').astype(np.float64) / 65535
    lo, hi = np.array(e['lo']), np.array(e['hi'])
    v = amostrar(img, uv) * (hi - lo) + lo
    for i, p in e.get('a_parte', {}).items(): v[int(i)] = p
    return v


def main():
    uv, tri = malha_do_john()
    cmd = sys.argv[1]
    if cmd == 'para-imagem':
        for id_ in sys.argv[2:]:
            arq = para_imagem(id_, uv, tri)
            volta = de_imagem(id_, uv)
            err = np.linalg.norm(volta - forma(id_), axis=1)
            print(f'{id_}: {arq}  ida e volta: erro médio {err.mean() * 1000:.3f} mm, pior {err.max() * 1000:.3f} mm')
    elif cmd == 'misturar':
        a, b, masc, saida = sys.argv[2:6]
        for i in (a, b):
            if not os.path.exists(os.path.join(PASTA, f'forma_img_{i}.npy')): para_imagem(i, uv, tri)
        m = np.asarray(Image.open(masc).convert('L').resize((LADO, LADO)), float) / 255
        w = amostrar(m[..., None], uv)
        out = forma(a) * (1 - w) + forma(b) * w     # a máscara vive na planta; a mistura é feita ponto a ponto
        out.astype('<f4').tofile(saida)
        print(f'misturado: {(w > 0.5).sum()} pontos de {b}, {(w <= 0.5).sum()} de {a} → {saida}')


if __name__ == '__main__':
    main()
