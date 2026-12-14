"""RÉGUA DE SEMELHANÇA (11/12/2026): o rosto 3D parece a pessoa da foto? Nota 0–10.

Entrada: JSONs da página de medida (regua.html: 478 pontos do MediaPipe por imagem) e uma lista de pares
id → foto + capturas do 3D (frente 'f' e 45° 'q', feitas no /dev/digital).

O que mede (cada parte vira nota 0–10):
  FORMA  — os pontos que dizem quem a pessoa é (contorno do rosto, olhos, sobrancelhas, nariz, queixo; boca pesa
           pouco porque sorriso muda), alinhados em 3D (translação + rotação + escala, Procrustes) e medidos em
           relação à distância entre os olhos. A nota é COMPARATIVA, sem número chutado: o 3D do jogador contra a
           foto dele × contra as fotos dos outros (e a foto dele contra o 3D dos outros). Forma 8 = o 3D está mais
           perto da foto certa do que de 80% das erradas. (1ª versão calibrava "mesma pessoa × pessoas diferentes",
           mas fotos da mesma pessoa em ângulos e sorrisos diferentes variam MAIS que os cards do elenco entre si:
           a escala saía invertida.)
  PELE   — cor média das bochechas na foto × no 3D (ΔE no espaço Lab): ΔE ≤ 4 → 10, ΔE ≥ 24 → 0.
  QUEM É — o 3D de cada jogador é comparado com as fotos de TODOS; posição da foto certa no ranking
           (1º = a régua reconhece o jogador pelo 3D).
  NOTA   = 0,75 × forma + 0,25 × pele. Cabelo ainda NÃO entra (v1).

Uso: python scripts/digitalizar/regua_rosto.py PARES.json MEDIDAS1.json [MEDIDAS2.json ...] --saida PASTA [--folha]
  PARES.json: {"001": {"foto": "o/foto_001.png", "f": "out/R_001_f.png", "q": "out/R_001_q.png", "mesma": ["...outra foto da mesma pessoa..."]}, ...}
  As imagens são lidas da pasta do PARES.json (para a cor e a folha).
"""
from __future__ import annotations

import argparse
import json
import math
import os
from itertools import combinations

import numpy as np

# Índices do MediaPipe Face Mesh (478 pontos)
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
        150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
OLHOS = [33, 133, 159, 145, 160, 144, 158, 153, 362, 263, 386, 374, 385, 380, 387, 373]
SOBR = [70, 63, 105, 66, 107, 336, 296, 334, 293, 300]
NARIZ = [1, 2, 4, 5, 6, 168, 195, 197, 98, 327, 94, 48, 278, 129, 358]
QUEIXO = [152, 199, 175, 200]
BOCA = [61, 291, 0, 17, 13, 14, 78, 308]
PESO = {}
for g, w in ((OVAL, 1.0), (OLHOS, 1.2), (SOBR, 0.8), (NARIZ, 1.2), (QUEIXO, 1.0), (BOCA, 0.3)):
    for i in g:
        PESO[i] = max(PESO.get(i, 0), w)
IDX = np.array(sorted(PESO))
W = np.array([PESO[i] for i in IDX])
BOCHECHAS = ([50, 101, 118, 117, 123, 187, 205, 36], [280, 330, 347, 346, 352, 411, 425, 266])


def pontos(m):
    return np.asarray(m['p'], dtype=float)[:, :3]


def procrustes(a, b, w):
    """Distância entre os pontos a e b depois de alinhar b em a (rot + escala + transl.), em interoculares."""
    ww = w / w.sum()
    ca, cb = (a * ww[:, None]).sum(0), (b * ww[:, None]).sum(0)
    A, B = a - ca, b - cb
    H = (B * ww[:, None]).T @ A
    U, S, Vt = np.linalg.svd(H)
    d = np.sign(np.linalg.det(U @ Vt))
    D = np.diag([1, 1, d])
    Rm = U @ D @ Vt
    s = (S * np.diag(D)).sum() / (ww[:, None] * B * B).sum()
    B2 = s * B @ Rm
    io = np.linalg.norm(A[list(IDX).index(33)] - A[list(IDX).index(263)])
    return math.sqrt((ww * ((A - B2) ** 2).sum(1)).sum()) / io


def dist(m1, m2):
    return procrustes(pontos(m1)[IDX], pontos(m2)[IDX], W)


def srgb_lab(c):
    c = np.asarray(c, float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    x, y, z = M @ c / np.array([0.95047, 1.0, 1.08883])
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return np.array([116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))])


def cor_pele(img, m):
    from PIL import Image, ImageDraw
    p = pontos(m)
    im = Image.open(img).convert('RGB')
    mask = Image.new('L', im.size, 0)
    dr = ImageDraw.Draw(mask)
    for b in BOCHECHAS:
        dr.polygon([tuple(p[i, :2]) for i in b], fill=255)
    a = np.asarray(im)[np.asarray(mask) > 0]
    if len(a) < 20:
        return None
    # tira brilho estourado e sombra (10%–90% de luminância)
    l = a.mean(1)
    lo, hi = np.percentile(l, [10, 90])
    return srgb_lab(a[(l >= lo) & (l <= hi)].mean(0))


def nota(x, bom, ruim):
    return float(np.clip(10 * (ruim - x) / (ruim - bom), 0, 10))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pares')
    ap.add_argument('medidas', nargs='+')
    ap.add_argument('--saida', required=True)
    ap.add_argument('--folha', action='store_true')
    a = ap.parse_args()
    base = os.path.dirname(os.path.abspath(a.pares))
    P = json.load(open(a.pares, encoding='utf-8'))
    M = {}
    for f in a.medidas:
        M.update({k: v for k, v in json.load(open(f, encoding='utf-8')).items() if isinstance(v, dict)})
    ok = {i: p for i, p in P.items() if p['foto'] in M and p['f'] in M}
    falta = sorted(set(P) - set(ok))

    # calibração: mesma pessoa (fotos diferentes do mesmo atleta) × pessoas diferentes (fotos do elenco)
    mesma = [dist(M[p['foto']], M[o]) for p in ok.values() for o in p.get('mesma', []) if o in M]
    fotos = [p['foto'] for p in ok.values()]
    dif = [dist(M[x], M[y]) for x, y in combinations(fotos, 2)]
    bom = float(np.median(mesma)) if mesma else float('nan')
    ruim = float(np.median(dif))
    ids = list(ok)
    def comb(i, j):   # foto de i × 3D de j (frente e 45°)
        df = dist(M[ok[i]['foto']], M[ok[j]['f']])
        q = ok[j].get('q')
        return df if q not in M else 0.6 * df + 0.4 * dist(M[ok[i]['foto']], M[q])
    D = np.array([[comb(i, j) for j in ids] for i in ids])        # linha = foto, coluna = 3D

    R = {}
    for i, p in ok.items():
        df = dist(M[p['foto']], M[p['f']])
        dq = dist(M[p['foto']], M[p['q']]) if p.get('q') in M else None
        k = ids.index(i); d = D[k, k]
        outras_fotos = np.delete(D[:, k], k); outros_3d = np.delete(D[k, :], k)
        forma = 10 * 0.5 * ((outras_fotos > d).mean() + (outros_3d > d).mean())
        cf, c3 = cor_pele(os.path.join(base, p['foto']), M[p['foto']]), cor_pele(os.path.join(base, p['f']), M[p['f']])
        de = float(np.linalg.norm(cf - c3)) if cf is not None and c3 is not None else None
        pele = nota(de, 4, 24) if de is not None else None
        pos = int((D[:, k] < d).sum()) + 1
        total = 0.75 * forma + 0.25 * (pele if pele is not None else forma)
        R[i] = dict(nota=round(total, 1), forma=round(forma, 1), pele=None if pele is None else round(pele, 1),
                    dist_frente=round(df, 4), dist_45=None if dq is None else round(dq, 4), delta_e=None if de is None else round(de, 1),
                    quem_e=pos, de=len(ok))
    os.makedirs(a.saida, exist_ok=True)
    res = dict(referencia=dict(mesma_pessoa=round(bom, 4), pessoas_diferentes=round(ruim, 4), n_mesma=len(mesma), n_dif=len(dif)),
               media=round(float(np.mean([r['nota'] for r in R.values()])), 2),
               reconhecidos=sum(r['quem_e'] == 1 for r in R.values()), total=len(R), sem_medida=falta, jogadores=R)
    json.dump(res, open(os.path.join(a.saida, 'regua_rosto.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f"referência: fotos da mesma pessoa {bom:.4f} (n {len(mesma)}) | fotos de pessoas diferentes {ruim:.4f} (n {len(dif)})")
    print(f"média {res['media']}  | reconhecidos pelo 3D: {res['reconhecidos']}/{len(R)}  | sem medida: {falta}")
    for i, r in sorted(R.items(), key=lambda kv: -kv[1]['nota']):
        print(f"{i}  nota {r['nota']:4.1f}  forma {r['forma']:4.1f}  pele {r['pele'] if r['pele'] is not None else '-':>4}  dE {r['delta_e']}  quem-e {r['quem_e']}º/{r['de']}")
    if a.folha:
        folha(R, P, base, a.saida)


def folha(R, P, base, saida):
    from PIL import Image, ImageDraw, ImageFont
    try:
        ft = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 18)
    except OSError:
        ft = ImageFont.load_default()
    ids = sorted(R, key=lambda i: -R[i]['nota'])
    cel, por = 200, 4
    lin = math.ceil(len(ids) / por)
    im = Image.new('RGB', (por * 2 * cel, lin * (cel + 28)), '#0c0c0e')
    d = ImageDraw.Draw(im)
    for k, i in enumerate(ids):
        x, y = (k % por) * 2 * cel, (k // por) * (cel + 28)
        for n, chave in enumerate(('foto', 'f')):
            t = Image.open(os.path.join(base, P[i][chave])).convert('RGB')
            s = min(t.size)
            t = t.crop(((t.width - s) // 2, 0, (t.width - s) // 2 + s, s)) if chave == 'foto' else t.crop((312, 120, 712, 520))
            im.paste(t.resize((cel, cel)), (x + n * cel, y))
        r = R[i]
        cor = '#5ad15a' if r['nota'] >= 7 else '#ffd84a' if r['nota'] >= 4 else '#ff6a5a'
        d.text((x + 6, y + cel + 4), f"{i}  {r['nota']:.1f}  forma {r['forma']:.1f} pele {r['pele'] if r['pele'] is not None else '-'} #{r['quem_e']}", fill=cor, font=ft)
    im.save(os.path.join(saida, 'regua_rosto.png'))


if __name__ == '__main__':
    main()
