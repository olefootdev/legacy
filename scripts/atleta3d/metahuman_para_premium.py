"""MetaHuman → cabeça Premium do jogo (docs/ATLETA-PREMIUM.md). Item 3 do motor de rostos (11/12/2026).

AINDA NÃO TESTADO COM UM EXPORT DE VERDADE: o primeiro sai do Mac do fundador
(arte-comprada/pacote-mac-metahuman/LEIA-PRIMEIRO.md). Os nomes de material do MetaHuman abaixo são os que a Epic
costuma usar; o script lista tudo o que achou e para com uma mensagem clara se faltar a pele.

Uso (Blender 4.5):
  blender -b -P scripts/atleta3d/metahuman_para_premium.py -- PASTA_DO_EXPORT KIT_CABECA.glb SAIDA/cabeca.glb [--cabelo-lod 3]

O que faz:
  1. Importa todo .fbx/.glb/.gltf da pasta do export (cabeça, olhos, dentes, cabelo, sobrancelha, cílios, barba).
  2. Fica só com o LOD 0 da pele (o cabelo usa o LOD de *cards*, padrão 3: fios não cabem no navegador).
  3. Dá o nome de material que a engine lê: premium_pele / _olho / _cornea / _cabelo / _sobrancelha / _barba / _dentes.
  4. Encaixa no kit (kit_cabeca.glb, de scripts/atleta3d/kit_premium.py): mesma altura dos olhos e mesma largura
     de cabeça que a cabeça-base, e prende tudo no esqueleto do kit (pele: pesos copiados da cabeça-base, que dá a
     emenda do pescoço; o resto 100% em mixamorig:Head).
  5. Reduz a pele a ≤ 30 mil triângulos e o cabelo a ≤ 40 mil; texturas a 4096 (pele) / 2048 (cabelo) / 1024 (olho).
  6. Renomeia as formas de expressão para o padrão ARKit quando acha (piscar, sorriso, jawOpen, browDown).
  7. Exporta o .glb e imprime um relatório (triângulos, texturas, tamanho, o que faltou).
"""
import os
import re
import sys

import bpy

a = sys.argv[sys.argv.index('--') + 1:]
PASTA, KIT, SAIDA = a[0], a[1], a[2]
CAB_LOD = int(a[a.index('--cabelo-lod') + 1]) if '--cabelo-lod' in a else 3
LIMITE = {'premium_pele': 30000, 'premium_cabelo': 40000, 'premium_barba': 15000, 'premium_sobrancelha': 3000, 'premium_olho': 2000, 'premium_cornea': 1000, 'premium_dentes': 3000}
TEX = {'premium_pele': 4096, 'premium_cabelo': 2048, 'premium_barba': 2048, 'premium_sobrancelha': 1024, 'premium_olho': 1024, 'premium_cornea': 512, 'premium_dentes': 1024}
# nome do material (ou do objeto) do MetaHuman → peça do jogo; a primeira regra que bate vence
REGRAS = [
    (r'eye.?occlusion|lacrimal|eyeshell|cartilage', None),            # cascas de efeito do Unreal: fora
    (r'eyelash', None),                                                # cílio vai na textura da pele
    (r'cornea|eye.?(refractive|shell|transparent)', 'premium_cornea'),
    (r'eye', 'premium_olho'),
    (r'teeth|tongue|saliva', 'premium_dentes'),
    (r'brow', 'premium_sobrancelha'),
    (r'beard|mustache|stubble|goatee', 'premium_barba'),
    (r'hair|groom|card', 'premium_cabelo'),
    (r'head|face|skin|body', 'premium_pele'),
]
ARKIT = {  # padrões de nome de forma do MetaHuman → nome que a engine lê
    'eyeBlinkLeft': r'(eye.?blink|blink).?(l\b|left|_l)', 'eyeBlinkRight': r'(eye.?blink|blink).?(r\b|right|_r)',
    'jawOpen': r'jaw.?open', 'mouthSmileLeft': r'(mouth.?)?(smile|corner.?pull).?(l\b|left|_l)', 'mouthSmileRight': r'(mouth.?)?(smile|corner.?pull).?(r\b|right|_r)',
    'browDownLeft': r'brow.?(down|lower).?(l\b|left|_l)', 'browDownRight': r'brow.?(down|lower).?(r\b|right|_r)',
}
relatorio = []


def peca(nome):
    n = nome.lower()
    for padrao, alvo in REGRAS:
        if re.search(padrao, n):
            return alvo
    return '?'


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=KIT)
kit = set(bpy.data.objects)
arm = next(o for o in kit if o.type == 'ARMATURE')
base = next(o for o in kit if o.type == 'MESH' and o.name.startswith('CABECA_BASE'))
for f in sorted(os.listdir(PASTA)):
    c = os.path.join(PASTA, f)
    if f.lower().endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=c, use_image_search=True)
    elif f.lower().endswith(('.glb', '.gltf')): bpy.ops.import_scene.gltf(filepath=c)
novos = [o for o in bpy.data.objects if o not in kit]
for o in novos:
    if o.type == 'ARMATURE': bpy.data.objects.remove(o)              # o esqueleto do MetaHuman não vem: usamos o do kit
malhas = [o for o in bpy.data.objects if o not in kit and o.type == 'MESH']
if not malhas: sys.exit('nenhuma malha no export: confira a pasta')

# LOD: pele no 0; cabelo no LOD de cards
def lod(o):
    m = re.search(r'lod_?(\d)', o.name.lower()); return int(m.group(1)) if m else 0
pecas = {}
for o in malhas:
    mat = o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else o.name
    alvo = peca(mat) if peca(mat) != '?' else peca(o.name)
    quer = CAB_LOD if alvo in ('premium_cabelo', 'premium_barba', 'premium_sobrancelha') else 0
    tem_lods = any(lod(x) for x in malhas)
    if alvo is None or (tem_lods and lod(o) != quer):
        relatorio.append(f'fora: {o.name} ({mat})'); bpy.data.objects.remove(o); continue
    if alvo == '?':
        relatorio.append(f'SEM REGRA (fica de fora, ver o nome): {o.name} ({mat})'); bpy.data.objects.remove(o); continue
    for s in o.material_slots:
        if s.material: s.material.name = alvo
    pecas.setdefault(alvo, []).append(o)
if 'premium_pele' not in pecas: sys.exit('não achei a pele (cabeça) no export; nomes vistos: ' + ', '.join(o.name for o in malhas))

# junta cada peça num objeto só
for alvo, obs in pecas.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    obs[0].name = alvo; pecas[alvo] = [obs[0]]
pele = pecas['premium_pele'][0]

# encaixe no kit: a pele do MetaHuman (em cm, Z para cima depois do import) vai para a altura e a largura da cabeça-base
def caixa(o):
    import mathutils
    v = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    return [min(p[i] for p in v) for i in range(3)], [max(p[i] for p in v) for i in range(3)]
(b0, b1), (p0, p1) = caixa(base), caixa(pele)
esc = (b1[0] - b0[0]) / max(1e-6, p1[0] - p0[0])                      # mesma largura de cabeça
for obs in pecas.values():
    o = obs[0]; o.scale = [s * esc for s in o.scale]
bpy.context.view_layer.update()
(p0, p1) = caixa(pele)
d = [(b0[0] + b1[0]) / 2 - (p0[0] + p1[0]) / 2, (b0[1] + b1[1]) / 2 - (p0[1] + p1[1]) / 2, b1[2] - p1[2]]   # topo com topo
for obs in pecas.values():
    o = obs[0]; o.location = [o.location[i] + d[i] for i in range(3)]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
relatorio.append(f'encaixe: escala ×{esc:.4f}, deslocamento {[round(x, 4) for x in d]} (CONFERIR a altura dos olhos no kit)')

# reduzir
for alvo, obs in pecas.items():
    o = obs[0]; n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > LIMITE.get(alvo, 1e9):
        m = o.modifiers.new('reduz', 'DECIMATE'); m.ratio = LIMITE[alvo] / n
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='reduz')
    relatorio.append(f'{alvo}: {n} → {sum(len(p.vertices) - 2 for p in o.data.polygons)} tri')

# expressões → ARKit
if pele.data.shape_keys:
    achou = {}
    for k in pele.data.shape_keys.key_blocks:
        for alvo, padrao in ARKIT.items():
            if alvo not in achou and re.search(padrao, k.name, re.I): achou[alvo] = k.name; k.name = alvo
    relatorio.append(f'expressões ARKit: {sorted(achou)}; faltam {sorted(set(ARKIT) - set(achou))}')
    obrig = {'eyeBlinkLeft', 'eyeBlinkRight'} - set(achou)
    if obrig: relatorio.append(f'ATENÇÃO: sem {obrig} — a engine não pisca esta cabeça')
else:
    relatorio.append('ATENÇÃO: a pele veio sem formas (shape keys): sem piscar')

# esqueleto do kit: pele copia os pesos da cabeça-base (emenda do pescoço); o resto, 100% na cabeça
cab = next(b.name for b in arm.data.bones if b.name.endswith('Head'))
for alvo, obs in pecas.items():
    o = obs[0]
    for g in list(o.vertex_groups): o.vertex_groups.remove(g)
    if alvo == 'premium_pele':
        for g in base.vertex_groups: o.vertex_groups.new(name=g.name)
        dt = o.modifiers.new('pesos', 'DATA_TRANSFER'); dt.object = base; dt.use_vert_data = True
        dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
        dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='pesos')
    else:
        g = o.vertex_groups.new(name=cab); g.add(range(len(o.data.vertices)), 1.0, 'REPLACE')
    o.parent = arm; md = o.modifiers.new('esqueleto', 'ARMATURE'); md.object = arm

# texturas no tamanho do orçamento
for alvo, obs in pecas.items():
    for s in obs[0].material_slots:
        if not s.material or not s.material.use_nodes: continue
        for nd in s.material.node_tree.nodes:
            if nd.type == 'TEX_IMAGE' and nd.image and max(nd.image.size) > TEX.get(alvo, 2048):
                k = TEX[alvo] / max(nd.image.size); nd.image.scale(int(nd.image.size[0] * k), int(nd.image.size[1] * k))

bpy.data.objects.remove(base)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name not in pecas and o not in [x[0] for x in pecas.values()]: bpy.data.objects.remove(o)
os.makedirs(os.path.dirname(os.path.abspath(SAIDA)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=SAIDA, export_format='GLB', export_animations=False, export_image_format='AUTO', export_morph=True, export_skins=True)
mb = os.path.getsize(SAIDA) / 1e6
relatorio.append(f'GLB {mb:.1f} MB ' + ('(OK ≤ 25 MB)' if mb <= 25 else '(ACIMA de 25 MB: reduzir texturas)'))
print('\n'.join(['── MetaHuman → Premium ──'] + relatorio))
