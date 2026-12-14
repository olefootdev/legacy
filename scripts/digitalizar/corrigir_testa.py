"""Testa saltada (11/12/2026): o "volume do couro" do e5.js infla a cabeça pra dar volume ao penteado (até 2,5 cm no
afro), e a inflação começa INTEIRA já na primeira fileira de vértices depois da linha do cabelo: no 043 a testa está a
0 mm e o vértice seguinte, 9 mm acima, a +20 mm. Esse degrau (com textura de pele embaixo) é a "testa saltada".
Cabelo de verdade nasce fino na linha do cabelo e ganha volume aos poucos.

Correção 1 — o CRÂNIO DA BASE: a cabeça-base do JOHN (feita pra levar cabelo pintado) tem a testa que inclina pra trás
(-20°) e de repente fica reta por 2,4 cm (y 1,738 → 1,762) antes de cair pro topo: uma prateleira na frente do crânio.
Todas as cabeças herdam. A faixa da testa (y 1,728–1,788, frente) é alisada por bi-Laplaciano (a curva segue contínua
da sobrancelha ao topo) e entra CRANIO (65%) do alisamento — 100% recuava a testa até 17 mm (testa deitada demais).

Correção 2 — o volume (o que passa de LIMITE da cabeça-base do JOHN) cresce numa RAMPA de 0 a RAMPA mm de distância da
pele mais próxima (smoothstep). Cabelo = vértice a menos de 6 mm de uma raiz de lâmina (funciona pra loiro também, onde
a cor não separa). As lâminas acompanham: cada vértice de lâmina anda o mesmo que o couro embaixo dele.

  python scripts/digitalizar/corrigir_testa.py [IDs...] [--ver]
Grava forma_/normal_<id>.bin (public/partida3d/comprado/digital/) e arte-comprada/digital-john/cabelo_<id>.json.
SEMPRE a partir do backup (arte-comprada/backup-testa-2026-12-11/): rodar de novo não acumula.
Depois: OLE_CORPO=comprado npx tsx scripts/digitalizar/cabelo-leve.mts ; python scripts/digitalizar/cabelo2.py ;
python scripts/digitalizar/dna_facial.py
"""
import glob
import json
import os
import struct
import sys

import numpy as np

# OLE_CORPO=livre: as cabeças do corpo livre (público, linha.glb). A cabeça-base livre não tem a prateleira → sem a correção 1.
LIVRE = os.environ.get('OLE_CORPO') == 'livre'
D = 'public/partida3d/livre/digital/' if LIVRE else 'public/partida3d/comprado/digital/'
FONTE = 'arte-comprada/digital-livre/' if LIVRE else 'arte-comprada/digital-john/'
BK = 'arte-comprada/backup-testa-livre-2026-12-11/' if LIVRE else 'arte-comprada/backup-testa-2026-12-11/'
CRANIO = 0.0 if LIVRE else 0.65
LIMITE = 0.0025
RAMPA = 0.025
EH_CABELO = 0.006


def cabeca_base():
    b = open('public/partida3d/livre/linha.glb' if LIVRE else 'public/partida3d/comprado/jogador01.glb', 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n]); binc = b[20 + n + 8:]

    def ler(ai):
        a = j['accessors'][ai]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; v = j['bufferViews'][a['bufferView']]
        tp = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        return np.frombuffer(binc, tp, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    for m in j['meshes']:
        if (m.get('name') == 'male_muscle_13290.004') if LIVRE else ('f_idade_p' in ((m.get('extras') or {}).get('targetNames') or [])):
            pr = m['primitives'][0]
            return ler(pr['attributes']['POSITION']).astype(float), ler(pr['indices']).ravel().reshape(-1, 3)


def normais(P, T):
    # solda as emendas (mesma posição = mesmo vértice), senão aparece risco de luz na costura da UV
    chave = np.round(P / 1e-5).astype(np.int64)
    _, grupo = np.unique(chave, axis=0, return_inverse=True); grupo = grupo.ravel()
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    G = np.zeros((grupo.max() + 1, 3))
    for k in range(3): np.add.at(G, grupo[T[:, k]], fn)
    N = G[grupo]
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


def cranio(base, T):
    """Deslocamento (por vértice) que tira a prateleira da testa da cabeça-base. Malha soldada (sem abrir emenda)."""
    chave = np.round(base / 1e-5).astype(np.int64); _, inv = np.unique(chave, axis=0, return_inverse=True); inv = inv.ravel()
    U = np.zeros((inv.max() + 1, 3)); np.add.at(U, inv, base); U /= np.bincount(inv)[:, None]
    nb = [set() for _ in range(len(U))]
    for t in T:
        a, b, c = inv[t]
        for p, q in ((a, b), (b, c), (c, a)):
            if p != q: nb[p].add(q); nb[q].add(p)
    n = len(U); L = -np.eye(n)
    for p in range(n):
        for q in nb[p]: L[p, q] = 1 / len(nb[p])
    L2 = L @ L
    R = np.where((U[:, 1] > 1.728) & (U[:, 1] < 1.788) & (U[:, 2] > 0.015) & (np.abs(U[:, 0]) < 0.062))[0]
    fora = np.setdiff1d(np.arange(n), R)
    X = U.copy(); X[R] = np.linalg.solve(L2[np.ix_(R, R)], -L2[np.ix_(R, fora)] @ U[fora])
    return ((X - U) * CRANIO)[inv]


def corrigir(id_, base0, T, DC, ver=False):
    F0 = np.fromfile(f'{BK}forma_{id_}.bin', '<f4').reshape(-1, 3).astype(float)
    F = F0 + DC                                   # correção 1: o crânio
    base = base0 + DC; Nb = normais(base, T)
    c = json.load(open(f'{BK}cabelo_{id_}.json'))
    P = np.array(c['p'], float).reshape(-1, 3)
    if not len(P):
        print(f'{id_}: careca — só o crânio (até {np.abs(DC).max() * 1000:.1f} mm)')
        if not ver:
            F.astype('<f4').tofile(f'{D}forma_{id_}.bin'); normais(F, T).astype('<f4').tofile(f'{D}normal_{id_}.bin')
            json.dump(c, open(f'{FONTE}cabelo_{id_}.json', 'w'))
        return
    u = np.array(c['u'], float).reshape(-1, 2)
    R = P[u[:, 1] == 0] if c['tipo'] == 'lamina' and (u[:, 1] == 0).any() else P[::3]
    R = R[::max(1, len(R) // 3000)]
    dist = np.array([np.min(np.linalg.norm(R - f, axis=1)) for f in F0])
    cabelo = dist < EH_CABELO
    pele = np.where(~cabelo)[0]
    dsk = np.array([np.min(np.linalg.norm(base[pele] - base[k], axis=1)) if cabelo[k] else 0.0 for k in range(len(F))])
    f = np.clip(dsk / RAMPA, 0, 1); f = f * f * (3 - 2 * f)
    d = ((F - base) * Nb).sum(1)
    excesso = np.maximum(0.0, d - LIMITE)
    G = F - Nb * (excesso * (1 - f))[:, None]
    chave = np.round(F / 1e-5).astype(np.int64)
    _, grupo = np.unique(chave, axis=0, return_inverse=True); grupo = grupo.ravel()
    soma = np.zeros((grupo.max() + 1, 3)); cnt = np.zeros(grupo.max() + 1)
    np.add.at(soma, grupo, G); np.add.at(cnt, grupo, 1); G = soma[grupo] / cnt[grupo, None]
    # as lâminas andam com o couro: média ponderada dos 3 vértices da cabeça mais perto (na cabeça original)
    delta = G - F0
    Q = P.copy()
    for a0 in range(0, len(P), 2000):
        bl = P[a0:a0 + 2000]
        dd = np.linalg.norm(bl[:, None, :] - F0[None, :, :], axis=2)
        k3 = np.argsort(dd, axis=1)[:, :3]; w = 1 / (np.take_along_axis(dd, k3, 1) + 1e-4)
        Q[a0:a0 + 2000] += (delta[k3] * w[:, :, None]).sum(1) / w.sum(1, keepdims=True)
    testa = (base[:, 1] > 1.70) & (base[:, 1] < 1.765) & (base[:, 2] > 0.06) & (np.abs(base[:, 0]) < 0.04)
    # o degrau: maior diferença de inflação entre vizinhos (arestas) na frente
    def degrau(X):
        dx = ((X - base) * Nb).sum(1)
        e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
        fr = (base[e[:, 0], 2] > base[:, 2].max() - 0.12) & (base[e[:, 0], 1] > base[:, 1].max() - 0.09)
        comp = np.linalg.norm(base[e[fr, 0]] - base[e[fr, 1]], axis=1)
        return np.max(np.abs(dx[e[fr, 0]] - dx[e[fr, 1]]) / (comp + 1e-6))
    print(f'{id_}: inclinação máx na frente {degrau(F):.2f} → {degrau(G):.2f} (1 = 45°) | couro movido até {np.abs(delta).max() * 1000:.1f} mm')
    if not ver:
        G.astype('<f4').tofile(f'{D}forma_{id_}.bin')
        normais(G, T).astype('<f4').tofile(f'{D}normal_{id_}.bin')
        c['p'] = np.round(Q.ravel(), 5).tolist()
        if c.get('faixa') and c['faixa'].get('p'):
            FP = np.array(c['faixa']['p'], float).reshape(-1, 3)
            dd = np.linalg.norm(FP[:, None, :] - F0[None, :, :], axis=2); k = dd.argmin(1)
            c['faixa']['p'] = np.round((FP + delta[k]).ravel(), 5).tolist()
        json.dump(c, open(f'{FONTE}cabelo_{id_}.json', 'w'))


if __name__ == '__main__':
    ver = '--ver' in sys.argv
    ids = [a for a in sys.argv[1:] if not a.startswith('--')] or sorted(os.path.basename(f)[6:9] for f in glob.glob(BK + 'forma_*.bin'))
    base, T = cabeca_base()
    DC = cranio(base, T) if CRANIO else np.zeros_like(base)
    print(f'crânio: até {np.abs(DC).max() * 1000:.1f} mm na faixa da testa')
    for i in ids:
        corrigir(i, base, T, DC, ver)
