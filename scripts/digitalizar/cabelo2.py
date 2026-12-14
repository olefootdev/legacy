"""cabelo2 — lâminas novas a partir das antigas (11/12/2026).

O cabelo antigo (e5.js) é ~3 mil "flocos" deitados sobre o couro inflado: de longe lê como capacete com tufos em cima.
Aqui cada lâmina antiga vira só GUIA (raiz, direção, comprimento) e nasce uma lâmina nova:
  - em pé (crespo/cacho: sai do couro pra fora, como o fio de verdade; curto: penteado, mas descolado do couro);
  - com o atlas renderizado no Blender (scripts/digitalizar/atlas_cabelo.py) na ESCALA REAL: 1 célula = 10 × 40 mm;
  - com uma camada rala por cima (linha de cima do atlas) que desfaz o contorno.
Só "cacho" e "curto" por enquanto; dread, comprido, moicano e careca seguem o cabelo antigo.

  python scripts/digitalizar/cabelo2.py [IDs...]     (sem IDs = todos os cacho/curto)
Lê arte-comprada/digital-john/cabelo_<id>.json; grava public/partida3d/comprado/digital/cabelo2_<id>.bin (fora do git)
no mesmo formato de scripts/digitalizar/cabelo-leve.mts, com "atlas": 1 no cabeçalho.
"""
import json
import math
import re
import struct
import sys

import numpy as np

FONTE = 'arte-comprada/digital-john/'
DEST = 'public/partida3d/comprado/digital/'
CELULA = 0.040          # altura física de uma célula do atlas (m)


def estilos():
    s = open('scripts/digitalizar/e5.js', encoding='utf-8').read()
    out = {}
    for m in re.finditer(r"'(\d{3})':\{([^\n]*)", s):
        b = m.group(2)
        f = re.search(r"fios:'(\w+)'", b)
        if not f or f.group(1) not in ('cacho', 'curto') or 'cai:' in b or 'moicano' in b:
            continue
        crespo = "tex:'crespo'" in b
        out[m.group(1)] = 'crespo' if f.group(1) == 'cacho' and crespo else 'cacheado' if f.group(1) == 'cacho' else 'curto'
    return out


COLUNAS = {'crespo': (0, 1), 'cacheado': (2, 3), 'curto': (6, 7)}


def guias(c):
    p = np.array(c['p'], float).reshape(-1, 3); n = np.array(c['n'], float).reshape(-1, 3)
    u = np.array(c['u'], float).reshape(-1, 2); tom = np.array(c['c'], float)
    ini = [j for j in range(0, len(p), 2) if u[j, 1] == 0] + [len(p)]
    G = []
    for a, b in zip(ini[:-1], ini[1:]):
        if b - a < 4: continue
        meio = 0.5 * (p[a:b:2] + p[a + 1:b:2])
        nr = n[a] + n[a + 1]; nr /= np.linalg.norm(nr) + 1e-9
        G.append(dict(raiz=meio[0], ponta=meio[-1], n=nr, mecha=bool(tom[a:b].max() > 2.3)))
    return G


def girar(v, eixo, ang):
    eixo = eixo / np.linalg.norm(eixo)
    return v * math.cos(ang) + np.cross(eixo, v) * math.sin(ang) + eixo * np.dot(eixo, v) * (1 - math.cos(ang))


def gerar(id_, estilo, c):
    rng = np.random.default_rng(int(id_) * 7919)
    P, N, U, C, I = [], [], [], [], []
    K = 5

    def lamina(raiz, dirc, dobra, lado, larg, L, col, linha, tomL, mecha):
        o = len(P)
        for k in range(K):
            q = k / (K - 1)
            ponto = raiz + dirc * L * q + dobra * L * 0.18 * q * q
            tg = dirc + dobra * 0.36 * q; tg /= np.linalg.norm(tg)
            sd = lado - tg * np.dot(lado, tg); sd /= np.linalg.norm(sd) + 1e-9
            w = larg * (1 - 0.3 * q)
            for e in (-1, 1):
                P.append(ponto + sd * e * w / 2)
                nm = dirc * 0.35 + nraiz * 0.65 + sd * e * 0.3; N.append(nm / np.linalg.norm(nm))
                U.append(((col + (0.04 if e < 0 else 0.96)) / 8, linha * 0.5 + 0.5 * min(1.0, L / CELULA) * q))
                C.append(2.5 if mecha else tomL * (0.55 + 0.45 * min(1.0, q * 1.6)))
            if k:
                b = o + k * 2
                I.extend([b - 2, b - 1, b, b - 1, b + 1, b])

    for g in guias(c):
        nraiz = g['n']
        d = g['ponta'] - g['raiz']; L0 = float(np.linalg.norm(d)); dh = d / (L0 + 1e-9)
        raiz = g['raiz'] - nraiz * 0.0025                       # nasce dentro do couro: sem degrau na raiz
        col = COLUNAS[estilo][int(rng.integers(2))]
        if estilo in ('crespo', 'cacheado'):
            # o couro já vem inflado com o volume do penteado: a lâmina só dá a textura e o contorno (curta, a ~45°)
            frente = max(0.0, -dh[1]) * max(0.0, nraiz[2])          # guia da linha da frente apontando pra baixo (testa)
            L = float(np.clip(L0 * 0.7 + 0.004, 0.006, 0.022)) * (1 - 0.5 * frente)
            em_pe = 0.55 if estilo == 'crespo' else 0.3
            dirc = dh * (0.65 - 0.4 * frente) + nraiz * (em_pe + 0.4 * frente) + rng.normal(0, 0.15, 3); dirc /= np.linalg.norm(dirc)
            base = np.cross(dirc, nraiz); base = base if np.linalg.norm(base) > 1e-6 else np.cross(dirc, [0, 1, 0])
            lado = girar(base / np.linalg.norm(base), dirc, rng.uniform(-1.4, 1.4))
            linha = 1 if rng.random() < 0.3 else 0
            lamina(raiz, dirc, dh * 0.6, lado, 0.0085 * rng.uniform(0.8, 1.2), L, col, linha, 0.75 + 0.5 * rng.random(), g['mecha'])
            if rng.random() < 0.3 and frente < 0.3:                              # penugem de cima: mais em pé, rala (contorno macio)
                d2 = nraiz * 0.6 + dh * 0.5 + rng.normal(0, 0.25, 3); d2 /= np.linalg.norm(d2)
                lado2 = girar(lado, d2, rng.uniform(0.6, 1.6))
                lamina(raiz + nraiz * 0.002, d2, dh * 0.3, lado2, 0.008 * rng.uniform(0.8, 1.2), L * rng.uniform(0.7, 1.0), col, 1, 0.8 + 0.5 * rng.random(), g['mecha'])
        else:  # curto: penteado na direção da guia, descolado do couro
            # deitado e penteado: quase rente (só descola o bastante pra não sumir no couro); na linha da frente, mais curto
            frente = max(0.0, -dh[1]) * max(0.0, nraiz[2])
            L = float(np.clip(L0 * 1.0 + 0.002, 0.004, 0.026)) * (1 - 0.45 * frente)
            dirc = dh * 0.95 + nraiz * 0.12 + rng.normal(0, 0.05, 3); dirc /= np.linalg.norm(dirc)
            base = np.cross(dirc, nraiz); lado = girar(base / (np.linalg.norm(base) + 1e-9), dirc, rng.uniform(-0.5, 0.5))
            lamina(raiz + nraiz * 0.0012, dirc, -nraiz * 0.35, lado, 0.0065 * rng.uniform(0.8, 1.2), L, col, 1 if rng.random() < 0.25 else 0, 0.75 + 0.5 * rng.random(), g['mecha'])
    if len(P) >= 65535:
        raise SystemExit(f'{id_}: {len(P)} vértices (> 65535): reduzir')
    return dict(tipo='lamina', cor=c['cor'], mecha=c.get('mecha'), atlas=1, estilo=estilo,
                p=np.array(P).ravel().tolist(), n=np.array(N).ravel().tolist(), u=np.array(U).ravel().tolist(), c=C, i=I, faixa=c['faixa'])


def empacotar(c):
    """Igual a cabelo-leve.mts: u32 tamanho do cabeçalho + cabeçalho JSON + blocos alinhados em 4."""
    partes, b, o = [], {}, 0

    def por(k, arr):
        nonlocal o
        by = arr.tobytes(); pad = (-len(by)) % 4
        b[k] = [o, len(by)]; partes.append(by + b'\0' * pad); o += len(by) + pad
    i16 = lambda a, s: np.round(np.array(a, float) * s).astype('<i2')
    por('p', i16(c['p'], 16000)); por('n', np.round(np.array(c['n']) * 127).astype('i1')); por('u', i16(c['u'], 3000))
    por('c', np.minimum(255, np.round(np.array(c['c']) * 100)).astype('u1')); por('i', np.array(c['i'], '<u2'))
    f = c['faixa']
    por('fp', i16(f['p'], 16000)); por('fn', np.round(np.array(f['n']) * 127).astype('i1')); por('fi', np.array(f['i'], '<u2'))
    h = json.dumps(dict(tipo=c['tipo'], cor=c['cor'], mecha=c['mecha'], atlas=1, b=b), separators=(',', ':'))
    h += ' ' * ((-len(h)) % 4)
    return struct.pack('<I', len(h)) + h.encode() + b''.join(partes)


if __name__ == '__main__':
    E = estilos()
    ids = sys.argv[1:] or sorted(E)
    for id_ in ids:
        if id_ not in E:
            print(id_, 'fica com o cabelo antigo'); continue
        c = json.load(open(f'{FONTE}cabelo_{id_}.json'))
        novo = gerar(id_, E[id_], c)
        open(f'{DEST}cabelo2_{id_}.bin', 'wb').write(empacotar(novo))
        print(id_, E[id_], len(novo['i']) // 3, 'tri', len(novo['p']) // 3, 'vert')
