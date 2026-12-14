"""Card dourado/sépia → foto de trabalho colorida para o e5 (os Genesis de edição especial só existem em dourado).
O brilho do card vira um degradê escuro → pele na sombra → pele → luz, com a pele escolhida à mão (a do card é ouro).
Uso: python scripts/digitalizar/colorir_card.py ID R,G,B SAIDA.png [FOSCO]
FOSCO (0–1, padrão 0): achata o brilho metálico do card dourado (reflexo vira pele).   (pele em sRGB 0–255; o card vem de public/players-photos)
Sai em 900×1200 (3× o card, como as fotos dos outros Genesis)."""
import sys
from PIL import Image, ImageFilter

i, pele, saida = sys.argv[1], [int(x) for x in sys.argv[2].split(',')], sys.argv[3]
fosco = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
card = Image.open(f'public/players-photos/genesis/GEN-{i}-card.webp').convert('RGB').resize((900, 1200), Image.LANCZOS)
card = card.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
L = card.convert('L')
# brilho médio do rosto (faixa central do terço de cima) = onde a pele "é" a cor escolhida
rosto = L.crop((330, 260, 570, 560))
media = sum(v * n for v, n in enumerate(rosto.histogram())) / (rosto.size[0] * rosto.size[1])
esc = (24, 17, 13)  # cabelo/sobrancelha
sombra = tuple(int(c * 0.55) for c in pele)
luz = tuple(min(255, int(c * 1.18 + 18)) for c in pele)
if fosco:  # reflexo do metal: acima do brilho médio, comprime; e suaviza o grão do card
    tv = media * 1.05
    L = L.point(lambda v: v if v <= tv else int(tv + (v - tv) * (1 - 0.75 * fosco)))
    L = Image.blend(L, L.filter(ImageFilter.GaussianBlur(1.6)), 0.5 * fosco)
paradas = [(0, esc), (media * 0.45, sombra), (media, pele), (min(250, media * 1.45), luz), (255, (255, 246, 236))]
lut = []
for v in range(256):
    for (a, ca), (b, cb) in zip(paradas, paradas[1:]):
        if v <= b:
            t = 0 if b == a else (v - a) / (b - a)
            lut.append(tuple(int(ca[k] + (cb[k] - ca[k]) * t) for k in range(3)))
            break
px = [lut[v] for v in (L.get_flattened_data() if hasattr(L, 'get_flattened_data') else L.getdata())]
out = Image.new('RGB', card.size); out.putdata(px); out.save(saida)
print(saida, 'brilho médio do rosto', round(media))
