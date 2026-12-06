"""
TECIDOS DO UNIFORME — gera as texturas de tecido da camisa e do calção (plano PLAYER-LAB § 12).

Sai um WebP por tecido em public/partida3d/atletas/texturas/tecido_<id>.webp, 512 × 512, ladrilhável
(todo período divide 512 e o ruído é feito por FFT, que já é periódico):
  R = altura do pano (0 = fundo do furo, 1 = topo da laçada)
  G = aspereza relativa (0,5 = a do material; acima = mais fosco)
O shader projeta a textura pela posição de repouso (triplanar), sem UV. Nada de foto: é tudo
desenhado aqui, então não tem licença de terceiro.

  python3 scripts/atleta3d/tecidos.py
"""
import os
import numpy as np
from PIL import Image

N = 512
SAIDA = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'partida3d', 'atletas', 'texturas')
y, x = np.mgrid[0:N, 0:N].astype(np.float64)
rng = np.random.default_rng(20261206)


def ruido(corte, semente):
    """Ruído periódico: branco filtrado no espectro (passa-baixa em `corte` ciclos por ladrilho)."""
    r = np.random.default_rng(semente).standard_normal((N, N))
    f = np.fft.fftfreq(N) * N
    fx, fy = np.meshgrid(f, f)
    filtro = np.exp(-(fx ** 2 + fy ** 2) / (2 * corte ** 2))
    v = np.real(np.fft.ifft2(np.fft.fft2(r) * filtro))
    return (v - v.mean()) / (v.std() + 1e-9)


def norm(v):
    return (v - v.min()) / (v.max() - v.min() + 1e-9)


def dryfit():
    """Malha de poliéster de camisa de jogo: colunas de laçadas em V + furinhos de ventilação em colmeia."""
    col = 64.0   # 8 colunas por ladrilho (ladrilho de 3,2 cm → coluna de 4 mm)
    lin = 32.0   # 16 carreiras
    cx = (x % col) / col - 0.5
    lacada = 0.5 + 0.5 * np.cos(2 * np.pi * (y / lin + np.abs(cx) * 0.9))
    lacada *= 1.0 - 0.55 * np.clip((np.abs(cx) - 0.32) / 0.18, 0, 1)
    # furinhos: um a cada 2 colunas × 2 carreiras, deslocados meio passo (colmeia)
    px, py = 2 * col, 2 * lin
    fx = (x % px) - px / 2
    fy = ((y + np.where((x // px) % 2 == 1, py / 2, 0)) % py) - py / 2
    d = np.sqrt((fx / 1.0) ** 2 + (fy / 0.8) ** 2)
    furo = np.clip(1.0 - (d - 7.0) / 3.0, 0, 1)
    h = lacada * 0.85 + 0.15 * norm(ruido(40, 1)) - 0.9 * furo
    h = norm(h)
    rug = 0.5 + 0.18 * (0.5 - lacada) + 0.25 * furo + 0.05 * ruido(60, 2)
    return h, rug


def piquet():
    """Piquet (camisa polo / retrô): favos em relevo, tecido mais fosco e mais grosso."""
    p = 32.0   # 16 favos por ladrilho
    fx = (x % p) - p / 2
    linha = (y // p) % 2
    fy = (((y + np.where(((x // p) % 2) == 1, p / 2, 0)) % p) - p / 2)
    d = np.maximum(np.abs(fx) * 1.0, np.abs(fy) * 0.9 + np.abs(fx) * 0.5)
    favo = np.clip(1.0 - d / (p * 0.46), 0, 1) ** 0.6
    _ = linha
    h = norm(favo * 0.9 + 0.1 * norm(ruido(50, 3)))
    rug = 0.62 + 0.15 * (0.5 - favo) + 0.05 * ruido(60, 4)
    return h, rug


def microfibra():
    """Microfibra do calção: sarja fina em diagonal (fecha mais, brilha um pouco mais)."""
    sarja = 0.5 + 0.5 * np.cos(2 * np.pi * (x + y) / 16.0)
    fio = 0.5 + 0.5 * np.cos(2 * np.pi * (x - y) / 64.0)
    h = norm(sarja * 0.7 + fio * 0.15 + 0.15 * norm(ruido(70, 5)))
    rug = 0.42 + 0.12 * (0.5 - sarja) + 0.04 * ruido(60, 6)
    return h, rug


def salvar(nome, h, rug):
    img = np.zeros((N, N, 3), np.uint8)
    img[..., 0] = np.round(np.clip(h, 0, 1) * 255)
    img[..., 1] = np.round(np.clip(rug, 0, 1) * 255)
    caminho = os.path.join(SAIDA, f'tecido_{nome}.webp')
    # WebP com perda: altura de pano aguenta e o download cai de ~350 KB pra ~50 KB por tecido
    Image.fromarray(img, 'RGB').save(caminho, 'WEBP', quality=82, method=6)
    # confere que ladrilha: a borda de cima tem que continuar na de baixo (e esquerda/direita)
    salto = max(np.abs(h[0] - h[-1]).mean(), np.abs(h[:, 0] - h[:, -1]).mean())
    print(f'{caminho}: {os.path.getsize(caminho) // 1024} KB, emenda média {salto:.3f}')


if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True)
    for nome, f in (('dryfit', dryfit), ('piquet', piquet), ('microfibra', microfibra)):
        salvar(nome, *f())
