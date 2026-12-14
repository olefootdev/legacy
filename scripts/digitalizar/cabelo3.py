"""Cabelo 3 — penteado que CRESCE do couro (fios simulados) e vira lâminas (hair cards), no formato do e5.

O cabelo do e5 (flocos e mechas jogadas sobre um couro inflado) lia como capacete/prateleira em cabelo médio
ondulado. Aqui cada mecha nasce numa raiz do couro, é penteada a partir do redemoinho, cai com a gravidade, desvia
da cabeça e da orelha (colisão com a malha da cabeça do próprio jogador), ganha o cacho solto em volta do eixo e
se junta em feixes (clump) — como um groom de verdade, só que barato pro navegador.

Sai no MESMO json do e5 (cabelo_ID.json: tipo lamina, p/n/u/c/i, faixa, cor) → scripts/digitalizar/publicar.py
faz o .bin e os níveis meio/leve como sempre. Textura: o atlas procedural de mechas lisas (rostoDigital.ts,
colunas 0–3): o cacho vem da geometria, não da textura.

  python scripts/digitalizar/cabelo3.py PASTA_DO_E5 ID [--estilo ondulado_medio] [--semente N]
  (lê PASTA/forma_ID.bin, normal_ID.bin e cabelo_ID.json do e5; reescreve PASTA/cabelo_ID.json, guarda o antigo em
   cabelo_ID_e5.json)
"""
import argparse
import json
import math
import os

import numpy as np

# Estilos: comprimentos em metros; linha = altura (y, espaço da cabeça) da raiz do cabelo na frente/lado/nuca.
ESTILOS = {
    # ondulado médio: franja solta caindo na testa até a sobrancelha, laterais cobrindo metade da orelha, nuca no
    # colarinho; cacho solto (raio ~1 cm), volume baixo em cima (nada de espantalho), pontas mais claras
    'ondulado_medio': dict(n=1500, comp=(0.09, 0.16), linha=(1.762, 1.735, 1.600), fim=(1.724, 1.655, 1.588),
                           vol=(0.002, 0.013), cacho=(0.008, 0.016), voltas=(1.2, 2.4), feixe=5, larg=(0.009, 0.016),
                           seg=12, ponta_clara=1.1, reflexo=0.6, atras_orelha=0.9, franja_rala=0.45),
}


def carregar(pasta, id_):
    V = np.fromfile(f'{pasta}/forma_{id_}.bin', '<f4').reshape(-1, 3).astype(float)
    N = np.fromfile(f'{pasta}/normal_{id_}.bin', '<f4').reshape(-1, 3).astype(float)
    return V, N


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gerar(V, N, E, rng):
    topo = V[:, 1].max()
    centro = np.array([0.0, topo - 0.10, -0.005])                 # meio do crânio
    redemoinho = np.array([0.012, topo - 0.004, -0.045])           # de onde o cabelo é penteado
    ang = lambda P: np.arctan2(P[:, 0], P[:, 2])                    # 0 = frente, ±π = nuca

    def linha(P):  # altura da raiz do cabelo em volta da cabeça (frente → lado → nuca)
        a = np.abs(ang(P)) / math.pi
        fr, la, nu = E['linha']
        return np.where(a < 0.5, fr + (la - fr) * suave(0.12, 0.5, a), la + (nu - la) * suave(0.5, 0.9, a))

    def fim(P):    # até onde a ponta pode descer
        a = np.abs(ang(P)) / math.pi
        fr, la, nu = E['fim']
        return np.where(a < 0.5, fr + (la - fr) * suave(0.10, 0.45, a), la + (nu - la) * suave(0.5, 0.85, a))

    # raízes: vértices do couro (acima da linha), sorteados e espalhados na superfície
    couro = np.where(V[:, 1] > linha(V) - 0.002)[0]
    nf = E['n'] // E['feixe']
    base = rng.choice(couro, nf)
    def na_superficie(P):
        d = ((P[:, None, :] - V[None, :, :]) ** 2).sum(-1); j = d.argmin(1)
        return P - N[j] * ((P - V[j]) * N[j]).sum(1, keepdims=True), N[j]
    R0, Nr = na_superficie(V[base] + rng.normal(0, 0.006, (nf, 3)))

    S = E['seg']
    camada = rng.uniform(0, 1, nf) ** 0.7                           # 0 = rente ao couro, 1 = por fora (volume)
    off = E['vol'][0] + (E['vol'][1] - E['vol'][0]) * camada
    L = E['comp'][0] + (E['comp'][1] - E['comp'][0]) * rng.uniform(0, 1, nf)

    # direção de penteado: tangente ao couro, saindo do redemoinho; a frente vai pra frente e cai na testa
    d0 = R0 - redemoinho; d0 -= Nr * (d0 * Nr).sum(1, keepdims=True); d0 /= np.linalg.norm(d0, axis=1, keepdims=True) + 1e-9
    # lado (acima da orelha): penteado pra trás — a orelha fica de fora, o cabelo passa atrás dela
    aR = np.abs(ang(R0)) / math.pi
    lado = suave(0.22, 0.38, aR) * (1 - suave(0.62, 0.78, aR))
    d0 += np.array([0, 0, -1.0]) * (E.get('atras_orelha', 0) * lado)[:, None]
    d0 -= Nr * (d0 * Nr).sum(1, keepdims=True)
    d0 += rng.normal(0, 0.18, d0.shape); d0 /= np.linalg.norm(d0, axis=1, keepdims=True)

    # guia de cada feixe: passo a passo, gravidade crescente, colisão com a cabeça (fica a `off` da pele)
    G = np.zeros((nf, S + 1, 3)); G[:, 0] = R0 + Nr * 0.0015
    d = d0 + Nr * 0.08; d /= np.linalg.norm(d, axis=1, keepdims=True)
    passo = L / S
    for k in range(1, S + 1):
        t = k / S
        g = np.array([0, -1.0, 0]) * (0.25 + 0.75 * t)
        d = d + g * 0.45; d /= np.linalg.norm(d, axis=1, keepdims=True)
        p = G[:, k - 1] + d * passo[:, None]
        # colisão: vértice da cabeça mais perto, empurra pra fora até a distância da camada
        dd = ((p[:, None, :] - V[None, :, :]) ** 2).sum(-1); j = dd.argmin(1)
        h = ((p - V[j]) * N[j]).sum(1)
        alvo = 0.0015 + off * suave(0.0, 0.35, t)
        # deita no couro: até ~60% do fio ele fica NA casca da sua camada (empurra e puxa); depois só não entra na cabeça
        deita = 1 - suave(0.45, 0.75, t)
        corr = np.maximum(0, alvo - h) + deita * np.minimum(0, alvo - h)
        p += N[j] * corr[:, None]
        d = p - G[:, k - 1]; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        G[:, k] = p
    # corta o que passa do comprimento da região (franja para na sobrancelha, lado na metade da orelha...)
    lim = fim(G[:, 0])
    frente = (np.abs(ang(G[:, 0])) / math.pi < 0.18) & (G[:, -1, 1] < E['linha'][0])
    lim = np.where(frente & (rng.random(len(lim)) < E.get('franja_rala', 0)), lim + 0.03, lim)   # parte da franja mais curta: a testa aparece entre as mechas
    ok = G[:, :, 1] >= lim[:, None]
    # orelha de fora: a mecha que chega na orelha (por cima ou pela frente) termina ali; a que passa atrás segue
    orelha = (np.abs(G[:, :, 0]) > 0.062) & (G[:, :, 1] > 1.615) & (G[:, :, 1] < 1.728) & (G[:, :, 2] > -0.072) & (G[:, :, 2] < 0.012)
    ok &= ~orelha
    ate = np.where(ok.all(1), S, ok.argmin(1))                         # 1º ponto abaixo do limite
    return G, Nr, ate, camada, centro


def feixes_em_laminas(G, Nr, ate, camada, centro, E, rng):
    P, Nn, U, C, I = [], [], [], [], []
    S = G.shape[1] - 1
    for f in range(G.shape[0]):
        m = int(ate[f])
        if m < 3:
            continue
        guia = G[f, :m + 1]
        # o cacho do feixe (todos os fios dele giram juntos): raio cresce da raiz pra ponta
        r0 = rng.uniform(*E['cacho']); vt = rng.uniform(*E['voltas']); fs = rng.uniform(0, 6.28)
        reflexo = rng.random() < E['reflexo']
        flick = rng.uniform(0.004, 0.016)
        for q in range(E['feixe']):
            esp = rng.normal(0, 0.0035, 3)                             # espalhado na raiz, junta na ponta (clump)
            fio = []
            for k in range(m + 1):
                t = k / S
                tg = guia[min(m, k + 1)] - guia[max(0, k - 1)]; tg /= np.linalg.norm(tg) + 1e-9
                fora = guia[k] - centro; fora -= tg * fora.dot(tg); fora /= np.linalg.norm(fora) + 1e-9
                lado = np.cross(tg, fora)
                a = fs + t * vt * 6.283 + q * 0.4
                rc = r0 * suave(0.12, 0.55, t)
                vira = fora * flick * suave(0.72, 1.0, t / max(1e-3, m / S))     # a ponta vira pra fora/cima (cacho solto na nuca e no lado)
                fio.append(guia[k] + (fora * math.cos(a) * 0.6 + lado * math.sin(a)) * rc + esp * (1 - 0.7 * suave(0.2, 1, t)) + vira)
            fio = np.array(fio)
            col = int(rng.integers(8 if E.get('atlas') == 2 else 4)); w0 = rng.uniform(*E['larg'])
            o = len(P)
            n = len(fio)
            for k in range(n):
                t = k / max(1, n - 1)
                tg = fio[min(n - 1, k + 1)] - fio[max(0, k - 1)]; tg /= np.linalg.norm(tg) + 1e-9
                fora = fio[k] - centro; fora /= np.linalg.norm(fora)
                sd = np.cross(tg, fora); sd /= np.linalg.norm(sd) + 1e-9
                w = w0 * (1 - 0.55 * t)
                tom = 0.58 + 0.40 * t + (E['ponta_clara'] * suave(0.45, 1, t) if reflexo else 0.15 * t)
                tom *= 0.85 + 0.3 * camada[f]                        # por dentro mais escuro (sombra do volume)
                for e in (-1, 1):
                    P.append(fio[k] + sd * e * w / 2)
                    nm = fora * 0.8 + sd * e * 0.25; Nn.append(nm / np.linalg.norm(nm))
                    U.append(((col + (0.04 if e < 0 else 0.96)) / 8, t))
                    C.append(min(2.2, tom))
                if k:
                    b = o + k * 2
                    I.extend([b - 2, b - 1, b, b - 1, b + 1, b])
    return P, Nn, U, C, I


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('pasta'); ap.add_argument('id'); ap.add_argument('--estilo', default='ondulado_medio'); ap.add_argument('--semente', type=int, default=0)
    a = ap.parse_args()
    E = ESTILOS[a.estilo]; rng = np.random.default_rng(int(a.id) * 7919 + a.semente)
    V, N = carregar(a.pasta, a.id)
    G, Nr, ate, camada, centro = gerar(V, N, E, rng)
    P, Nn, U, C, I = feixes_em_laminas(G, Nr, ate, camada, centro, E, rng)
    if len(P) >= 65535:
        raise SystemExit(f'{len(P)} vértices (> 65535): reduzir n')
    arq = f'{a.pasta}/cabelo_{a.id}.json'
    velho = json.load(open(arq))
    if not os.path.exists(f'{a.pasta}/cabelo_{a.id}_e5.json'):
        json.dump(velho, open(f'{a.pasta}/cabelo_{a.id}_e5.json', 'w'))
    r = lambda x, k: [round(float(v), k) for v in np.array(x).ravel()]
    novo = dict(velho, tipo='lamina', **({'atlas': 2} if E.get('atlas') == 2 else {}), p=r(P, 5), n=r(Nn, 3), u=r(U, 4), c=r(C, 3), i=[int(x) for x in I],
                faixa=dict(p=[], n=[], i=[]))
    json.dump(novo, open(arq, 'w'))
    print(a.id, a.estilo, 'feixes', int((ate >= 3).sum()), 'tri', len(I) // 3, 'vert', len(P))
