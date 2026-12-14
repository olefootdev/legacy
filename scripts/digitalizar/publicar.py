"""Versão Windows/Python do publicar.sh: leva o que o e5 gerou pro laboratório e guarda a fonte (tudo fora do git).
Uso: [OLE_CORPO=comprado] python scripts/digitalizar/publicar.py PASTA_DE_SAIDA id1 id2 ...   (depois roda o cabelo-leve)"""
import os, shutil, subprocess, sys
from PIL import Image

R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
# OLE_CORPO=comprado: o rosto do JOHN (o corpo padrão) em vez do corpo livre.
JOHN = os.environ.get('OLE_CORPO') == 'comprado'
D = os.path.join(R, 'public', 'partida3d', 'comprado' if JOHN else 'livre', 'digital')
F = os.path.join(R, 'arte-comprada', 'digital-john' if JOHN else 'digital-livre')
os.makedirs(D, exist_ok=True); os.makedirs(F, exist_ok=True)
src, ids = sys.argv[1], sys.argv[2:]
for i in ids:
    if not os.path.exists(os.path.join(src, f'forma_{i}.bin')):
        sys.exit(f'falta {i}')
    for n in (f'forma_{i}.bin', f'normal_{i}.bin', f'tom_{i}.json'):
        shutil.copy(os.path.join(src, n), D)
    for n in (f'cabelo_{i}.json', f'tex_{i}.png'):
        shutil.copy(os.path.join(src, n), F)
    foto = os.path.join(src, f'foto_{i}.png')
    if os.path.exists(foto):
        shutil.copy(foto, F)
    tex = Image.open(os.path.join(src, f'tex_{i}.png')).convert('RGB')
    tex.save(os.path.join(D, f'rosto_{i}.jpg'), quality=88)
    tex.resize((1024, 1024), Image.LANCZOS).save(os.path.join(D, f'rosto1k_{i}.jpg'), quality=86)
    print('publicado', i)
subprocess.run('npx tsx scripts/digitalizar/cabelo-leve.mts', cwd=R, shell=True, check=True)
