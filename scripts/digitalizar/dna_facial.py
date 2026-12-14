"""DNA FACIAL (11/12/2026): o nosso modelo de rosto, feito só com os rostos que nós digitalizamos.

Todos os rostos do elenco estão na MESMA cabeça (a do padrão JOHN, 2114 pontos, `forma_<id>.bin`), então dá para
tirar a média e as direções em que os rostos variam (PCA). Cada rosto vira uma lista curta de números — o DNA —
e qualquer lista de números vira um rosto: é a base da fábrica de jovens sem clones, do envelhecimento etc.

Uso: python scripts/digitalizar/dna_facial.py [--pasta public/partida3d/comprado/digital] [--sem 900]
Sai em PASTA:
  dna_modelo.bin  — cabeçalho JSON (tamanho em uint32 + texto) + float32: média (N*3), componentes (K × N*3)
  dna_elenco.json — {"k": K, "desvio": [...], "variancia": [...], "dna": {"001": [...K números em desvios...]}}
O modelo é dado derivado da cabeça comprada: fica na pasta comprada (fora do git), como os rostos.
Jogador real (id 900+) fica FORA do modelo por padrão (o rosto dele não pode virar ingrediente de outros).
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re

import numpy as np


def carregar(pasta, sem):
    F = {}
    for f in sorted(glob.glob(os.path.join(pasta, 'forma_*.bin'))):
        i = re.search(r'forma_(\d+)\.bin', f).group(1)
        if any(i.startswith(s) for s in sem):
            continue
        F[i] = np.fromfile(f, '<f4').astype(np.float64)
    return F


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pasta', default='public/partida3d/comprado/digital')
    ap.add_argument('--sem', nargs='*', default=['9'], help='prefixos de id fora do modelo (padrão: 9xx = jogador real)')
    ap.add_argument('--k', type=int, default=0, help='componentes (0 = os que explicam 99,5%%)')
    a = ap.parse_args()
    F = carregar(a.pasta, a.sem)
    ids = list(F)
    X = np.stack([F[i] for i in ids])                    # (M, N*3)
    media = X.mean(0)
    U, S, Vt = np.linalg.svd(X - media, full_matrices=False)
    var = S ** 2 / (len(ids) - 1)
    acum = np.cumsum(var) / var.sum()
    K = a.k or int(np.searchsorted(acum, 0.995) + 1)
    C, desvio = Vt[:K], np.sqrt(var[:K])
    dna = ((X - media) @ C.T) / desvio                   # em desvios-padrão
    rec = media + (dna * desvio) @ C
    erro = np.sqrt(((rec - X).reshape(len(ids), -1, 3) ** 2).sum(2)).max(1)  # pior ponto, metros
    cab = json.dumps({'n': X.shape[1] // 3, 'k': K, 'ids': ids}).encode()
    with open(os.path.join(a.pasta, 'dna_modelo.bin'), 'wb') as f:
        f.write(np.uint32(len(cab)).tobytes()); f.write(cab)
        f.write(media.astype('<f4').tobytes()); f.write(C.astype('<f4').tobytes())
    json.dump({'k': K, 'desvio': desvio.round(6).tolist(), 'variancia': (var[:K] / var.sum()).round(5).tolist(),
               'dna': {i: dna[j].round(4).tolist() for j, i in enumerate(ids)}},
              open(os.path.join(a.pasta, 'dna_elenco.json'), 'w', encoding='utf-8'))
    print(f'{len(ids)} rostos, {X.shape[1] // 3} pontos  ->  K = {K} genes ({acum[K - 1] * 100:.1f}% da variação)')
    print('variação por gene (%):', ' '.join(f'{v * 100:.1f}' for v in var[:min(K, 12)] / var.sum()))
    print(f'reconstrução pelo DNA: pior ponto {erro.max() * 1000:.2f} mm (média dos piores {erro.mean() * 1000:.2f} mm)')
    # quão diferentes os rostos são entre si (no espaço do DNA) — régua contra clones
    D = np.sqrt(((dna[:, None] - dna[None]) ** 2).sum(2)); np.fill_diagonal(D, np.inf)
    j = np.unravel_index(np.argmin(D), D.shape)
    print(f'par mais parecido do elenco: {ids[j[0]]} × {ids[j[1]]}  (distância {D[j]:.2f}; mediana {np.median(D[np.isfinite(D)]):.2f})')


if __name__ == '__main__':
    main()
