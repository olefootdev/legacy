"""
PLAYER FACTORY · RÉGUA DE DEFORMAÇÃO (12/12): põe o corpo-padrão em 11 poses extremas e conta, perto de cada junta, quanta
malha AMASSA (o triângulo fica com menos da metade da área) ou ESTICA (mais que o dobro). É o rig cru: pesos e ossos do
arquivo, sem as correções que o jogo faz na hora (corpoAtleta.ts — joelho, cotovelo, torção, músculo).

  python scripts/atleta3d/regua_deformacao.py [arquivo.glb] [--json] [--pose NOME] [--cru]
A única correção do jogo que a régua repete é a da VIRILHA (mesma conta do VERT_VIRILHA); --cru desliga.
Só numpy. O corpo comprado fica fora do git: sem o arquivo, a régua avisa e sai.
"""
import json, struct, sys, os
import numpy as np
sys.stdout.reconfigure(encoding='utf-8')

arq = next((a for a in sys.argv[1:] if a.endswith('.glb')), 'public/partida3d/comprado/jogador01.glb')
if not os.path.exists(arq): print(f'– sem o arquivo {arq} (arte fora do git): nada medido'); sys.exit(0)
b = open(arq, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    t = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4'}[a['componentType']]; tam = np.dtype(t).itemsize * c
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or tam
    if s == tam: r = np.frombuffer(B, t, c * a['count'], o).reshape(a['count'], c)
    else: r = np.stack([np.frombuffer(B, t, c, o + k * s) for k in range(a['count'])])
    r = r.astype(float); return r / (255 if t == 'u1' else 65535) if a.get('normalized') else r
sk = J['skins'][0]['joints']; N = [J['nodes'][j]['name'].replace('mixamorig:', '') for j in sk]
BW = np.linalg.inv(acc(J['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)); pos = {m: BW[i][:3, 3] for i, m in enumerate(N)}
pai_no = {c: i for i, nd in enumerate(J['nodes']) for c in nd.get('children', [])}
def pai(k):
    x = pai_no.get(sk[k])
    while x is not None and x not in sk: x = pai_no.get(x)
    return None if x is None else sk.index(x)
ordem = sorted(range(len(N)), key=lambda k: len([1 for _ in iter(lambda s=[k]: s.__setitem__(0, pai(s[0])) or s[0], None)]))
def rot(ax, g):
    ax = np.array(ax, float); ax /= np.linalg.norm(ax); a = np.radians(g); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
MALHAS = []
for m in J['meshes']:
    for p in m['primitives']:
        A = p['attributes']
        if 'JOINTS_0' not in A: continue
        w = acc(A['WEIGHTS_0']); MALHAS.append((J['materials'][p['material']]['name'], acc(A['POSITION']), acc(A['JOINTS_0']).astype(int), w / np.maximum(w.sum(1, keepdims=True), 1e-9), acc(p['indices']).astype(int).reshape(-1, 3)))
area = lambda P, I: np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1) / 2
def posar(giros):
    """giros: {osso: [(eixo no mundo, graus), …]} → matriz de cada junta (FK em torno do pivô de repouso)."""
    G = np.tile(np.eye(4), (len(N), 1, 1))
    for k in ordem:
        Lm = np.eye(4)
        for ax, g in giros.get(N[k], []): R = rot(ax, g); T = np.eye(4); T[:3, :3] = R; T[:3, 3] = pos[N[k]] - R @ pos[N[k]]; Lm = Lm @ T
        p = pai(k); G[k] = (G[p] if p is not None else np.eye(4)) @ Lm
    return G
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
E, D = 'Left', 'Right'
def perna(l, quadril=0, joelho=0, abre=0): s = 1 if l == E else -1; return {f'{l}UpLeg': [(X, -quadril), (Z, s * abre)], f'{l}Leg': [(X, joelho)]}
def braco(l, sobe=0, frente=0, cotovelo=0, torce=0):
    s = 1 if l == E else -1; e = pos[f'{l}ForeArm'] - pos[f'{l}Arm']
    return {f'{l}Arm': [(Y, -s * frente), (Z, s * sobe)], f'{l}ForeArm': [(Y, -s * cotovelo)], f'{l}Hand': [(e, torce)]}
tronco = lambda dobra=0, gira=0, lado=0: {k: [(X, dobra / 3), (Y, gira / 3), (Z, lado / 3)] for k in ('Spine', 'Spine1', 'Spine2')}
POSES = {
    'agachamento fundo': {**perna(E, 115, 130), **perna(D, 115, 130), **tronco(25)},
    'sprint': {**perna(E, 85, 95), **perna(D, -25, 20), **braco(E, -70, -40, 90), **braco(D, -70, 60, 90), **tronco(15, 12)},
    'chute no máximo': {**perna(D, 105, 10), **perna(E, -10, 15), **tronco(-10, -25), **braco(E, 10, 20)},
    'cabeceio': {**tronco(-30), 'Neck': [(X, -25)], 'Head': [(X, 20)], **braco(E, -20, -30, 40), **braco(D, -20, -30, 40)},
    'carrinho': {**perna(D, 95, 5, 25), **perna(E, 40, 110), **tronco(-20, 20), **braco(E, 30, -30)},
    'salto': {**perna(E, 35, 70), **perna(D, -15, 30), **braco(E, 150), **braco(D, 150), **tronco(-12)},
    'braços levantados': {**braco(E, 165), **braco(D, 165)},
    'giro do tronco': {**tronco(0, 75), 'Neck': [(Y, -30)], 'Head': [(Y, -30)]},
    'joelho no máximo': {**perna(E, 30, 150)},
    'queda': {**perna(E, 70, 100, 30), **perna(D, 20, 40), **tronco(35, 30, 20), **braco(E, 60, 80, 60), **braco(D, 100, -30)},
    'comemoração': {**braco(E, 130, 20, 30, 80), **braco(D, 130, 20, 30, -80), **tronco(-15), 'Head': [(X, -25)]},
}
REGIOES = {  # nome → (ossos, raio em metros em torno da junta)
    'ombro': (['LeftArm', 'RightArm'], .15), 'cotovelo': (['LeftForeArm', 'RightForeArm'], .09), 'punho': (['LeftHand', 'RightHand'], .07),
    'virilha e quadril': (['LeftUpLeg', 'RightUpLeg'], .17), 'joelho': (['LeftLeg', 'RightLeg'], .11), 'tronco': (['Spine', 'Spine1', 'Spine2'], .16), 'pescoço': (['Neck'], .09),
}
# CORRECAO_VIRILHA: os mesmos números do VERT_VIRILHA (corpoAtleta.ts) — a faixa da frente desce e abre antes da dobra
sm = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
def corrigir(mat, Pm, giros):
    if '--cru' in sys.argv or not any(k in mat for k in ('calcao', 'camisa')): return Pm
    fl = lambda l: min(1, max(0, np.radians(-sum(a for ax, a in giros.get(l + 'UpLeg', []) if ax == X)) / 1.4))
    f = np.where(Pm[:, 0] > 0, fl(E), fl(D)) * sm(0, .04, Pm[:, 2]) * np.exp(-.5 * ((Pm[:, 1] - .93) / .055) ** 2) * sm(0, .03, abs(Pm[:, 0]))
    Q = Pm.copy(); Q[:, 1] -= .055 * f; Q[:, 0] += np.sign(Pm[:, 0]) * .02 * f; return Q
so = sys.argv[sys.argv.index('--pose') + 1] if '--pose' in sys.argv else None
saida, pior = [], {}
for nome, giros in POSES.items():
    if so and so != nome: continue
    G = posar(giros); linha = {}
    for reg, (oss, raio) in REGIOES.items():
        if not any(o in giros and any(abs(g) > 1 for _, g in giros[o]) for o in oss): continue
        tot = am = es = 0
        for mat, Pm, j, w, I in MALHAS:
            perto = np.zeros(len(Pm), bool)
            for o in oss:
                if o in giros: perto |= np.linalg.norm(Pm - pos[o], axis=1) < raio
            t = perto[I].all(1)
            if not t.any(): continue
            Q = np.einsum('vq,vqab,vb->va', w, G[j], np.c_[corrigir(mat, Pm, giros), np.ones(len(Pm))])[:, :3]
            r = area(Q, I[t]) / np.maximum(area(Pm, I[t]), 1e-12); tot += t.sum(); am += (r < .5).sum(); es += (r > 2).sum()
        if tot: linha[reg] = (100 * am / tot, 100 * es / tot, int(tot)); pior[reg] = max(pior.get(reg, (0, '')), (100 * am / tot, nome))
    saida.append((nome, linha))
if '--json' in sys.argv: print(json.dumps({n: {r: {'amassa': round(a, 1), 'estica': round(e, 1), 'triangulos': t} for r, (a, e, t) in l.items()} for n, l in saida}, ensure_ascii=False, indent=1)); sys.exit(0)
print(f'RÉGUA DE DEFORMAÇÃO · {os.path.basename(arq)} · {len(N)} ossos · {sum(len(m[4]) for m in MALHAS)} triângulos · {"rig cru" if "--cru" in sys.argv else "com a correção da virilha (as outras correções do jogo não entram)"}\n')
for nome, l in saida:
    print(f'{nome:20s} ' + ' · '.join(f'{r} {a:.0f}% amassa, {e:.0f}% estica' for r, (a, e, _) in l.items()))
print('\nPior caso por região (triângulos amassados a menos da metade):')
nota = 10.0
for r, (a, nome) in sorted(pior.items(), key=lambda x: -x[1][0]):
    est = 'ok' if a <= 8 else 'atenção' if a <= 18 else 'ruim'; nota -= 0 if a <= 8 else .6 if a <= 18 else 1.3
    print(f'  {r:18s} {a:5.1f}%  {est:8s} ({nome})')
print(f'\nNota: {max(0, nota):.1f} / 10   (ok ≤ 8% · atenção ≤ 18% · ruim acima)')
