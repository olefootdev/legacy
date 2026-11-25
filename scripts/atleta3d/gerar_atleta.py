"""
ATLETA 3D v2 — gera o jogador (MPFB/MakeHuman, assets CC0) pro palco 3D.

    B=/Applications/Blender.app/Contents/MacOS/Blender; G=scripts/atleta3d/gerar_atleta.py; O=public/partida3d/atletas
    C=short01,short02,short03,short04,afro01,long01,ponytail01,culturalibre_hair_02   # (o último vem do pacote Hair 01, CC0)
    # todo corpo traz todos os cortes (o Player Lab troca)
    $B -b --python $G -- --tipo forte --cabelos $C --saida $O/forte.gltf
    $B -b --python $G -- --tipo medio --cabelos $C --saida $O/medio.gltf
    $B -b --python $G -- --tipo magro --cabelos $C --saida $O/magro.gltf
    $B -b --python $G -- --tipo forte --goleiro --pele young_caucasian_male2 --cabelo short04 \
        --cabelos $C --saida $O/goleiro.gltf
    # pele que nenhum corpo usa por padrão (o jogo troca a textura por jogador):
    sips -s format jpeg -s formatOptions 86 -Z 1024 \
        ".../mpfb/data/skins/young_asian_male/young_lightskinned_male_diffuse3.png" --out $O/texturas/pele_young_asian_male.jpg

Sai .gltf + .bin por corpo e as texturas numa pasta COMPARTILHADA (texturas/): cabelo,
olhos, dentes e sobrancelha são os mesmos arquivos pra todo corpo — o navegador baixa uma vez.
Cada corpo traz VÁRIOS CORTES (malhas cabelo_<corte>); o jogo mostra um por jogador.

O que sai (GLB, Y pra cima, metros, pose T, esqueleto "mixamo"):
 - CORPO natural de atleta (sem "truque" no peito: quem resolve o peito é o tecido).
 - ROSTO VIVO: expressões como morph targets (piscar, apertar, sobrancelhas,
   boca aberta, sorriso, triste, comprime, nariz) no rosto, sobrancelha e dentes;
   olhos com morphs de olhar (esq/dir/cima/baixo). O jogo anima (src/partida3d/vida.ts).
 - UNIFORME COM CAIMENTO: a camisa não copia a anatomia. Em volta do tronco, cada
   fatia horizontal vira o CASCO CONVEXO do corpo e o pano PENDE do ponto mais largo
   acima (peito/costas) — sem vale entre os peitorais, sem entrar embaixo do peito.
   Manga = tubo que pende do deltoide, aberto no punho. Calção = PEÇA CONSTRUÍDA (não é pele empurrada):
   um pano só do cós até o fundilho, 7 cm abaixo do gancho do corpo, e dali duas pernas largas
   costuradas pelo meio; os pesos vêm da pele por proximidade. Bordas com dobra (espessura). Meião justo.
 - SOMBRA DE CONTATO gravada por vértice (COLOR_0): embaixo da manga, da barra, no pescoço, na órbita.
 - Materiais com nome (pele, cabelo, olhos, sobrancelha, dentes, chuteira, camisa,
   calcao, meiao) e MARCOS do corpo nos extras: o shader do jogo pinta escudo,
   listras, gola, número e nome sem textura por jogador (src/partida3d/uniforme3d.ts).

Precisa: Blender 4.5 + MPFB 2.0.18 + makehuman_system_assets_cc0 (nada disso vai pro git).
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, kdtree

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--saida", required=True)
ap.add_argument("--tipo", default="medio", choices=["forte", "medio", "magro"])
ap.add_argument("--pele", default=None)
ap.add_argument("--cabelo", default=None)
ap.add_argument("--cabelos", default="", help="cortes extras no mesmo arquivo (o jogo mostra um por jogador)")
ap.add_argument("--texturas", default="texturas", help="pasta das texturas (relativa ao .gltf), compartilhada entre os corpos")
ap.add_argument("--chuteira", default="shoes05", help="shoes05 = tênis esportivo com sola (shoes01 era sapato social)")
ap.add_argument("--goleiro", action="store_true", help="manga longa + luvas")
ap.add_argument("--nu", action="store_true", help="sem uniforme (pra avaliar o corpo)")
ap.add_argument("--sem-morfos", action="store_true", help="não grava os morphs de ROSTO (f_*) — arquivo menor, sem Player Lab")
ap.add_argument("--malha", default="male_muscle_13290", help="proxy do MakeHuman pro corpo ('base' = malha padrão)")
a = ap.parse_args(argv)

# ── tipos: corpo + rosto + visual padrão ──────────────────────────────────
# CORPO DE JOGADOR DE FUTEBOL (correção do fundador 19/11: "não é futebol americano").
# Referência: jogador de Champions — esguio, seco, ombro normal, pescoço normal,
# tronco enxuto, a força está na PERNA (coxa e panturrilha). Nada de ombro largo,
# trapézio ou pescoço grosso.
# CORPO E ROSTO DE HOMEM, JOGADOR DE FUTEBOL (fundador 19/11: "semblante e estrutura de
# mulher"). Medido, não no olho (o gerador imprime): ombro ≈ 25–26% da altura, quadril
# ≈ 70% do ombro, cintura quase reta (cintura/quadril ≈ 0,9 — a ampulheta é o sinal
# feminino mais forte), pescoço e braço de homem, rosto adulto e anguloso, sobrancelha
# grossa e reta, cabelo curto. Força na perna, sem ombro de futebol americano.
ROSTO_HOMEM = {
    "head-age-incr": 0.25, "head-square": 0.5,
    "chin-width-incr": 0.6, "chin-prominent-incr": 0.45, "chin-bones-incr": 0.6, "chin-height-incr": 0.15,
    "forehead-trans-forward": 0.5, "forehead-scale-vert-decr": 0.15, "eyebrows-trans-down": 0.45, "eyebrows-angle-down": 0.2,
    "l-cheek-volume-decr": 0.35, "r-cheek-volume-decr": 0.35, "l-cheek-bones-incr": 0.3, "r-cheek-bones-incr": 0.3,
    "nose-scale-horiz-incr": 0.25, "nose-volume-incr": 0.25,
    "mouth-upperlip-volume-decr": 0.4, "mouth-lowerlip-volume-decr": 0.3,
}
TIPOS = {
    # zagueiro: alto e forte, mas atleta de futebol
    "forte": dict(muscle=0.90, weight=0.64, height=0.62, ombro=0.3, pescoco=0.42, coxa=0.75, braco=0.6,
                  pele="young_caucasian_male", cabelo="short04", sobrancelha="eyebrow012",
                  rosto={"head-square": 0.6, "chin-width-incr": 0.7}),
    # meio-campista
    "medio": dict(muscle=0.86, weight=0.58, height=0.57, ombro=0.22, pescoco=0.34, coxa=0.65, braco=0.5,
                  pele="young_african_male", cabelo="afro01", sobrancelha="eyebrow012",
                  rosto={"l-cheek-bones-incr": 0.45, "r-cheek-bones-incr": 0.45}),
    # ponta: seco
    "magro": dict(muscle=0.82, weight=0.52, height=0.53, ombro=0.15, pescoco=0.26, coxa=0.55, braco=0.42,
                  pele="young_caucasian_male2", cabelo="short01", sobrancelha="eyebrow012",
                  rosto={"head-rectangular": 0.3, "nose-hump-incr": 0.25}),
}
t = TIPOS[a.tipo]
PELE = a.pele or t["pele"]
CABELO = a.cabelo or t["cabelo"]
RACA = "african" if "african" in PELE else "asian" if "asian" in PELE else "caucasian"

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

# ── 1. humano + esqueleto ─────────────────────────────────────────────────
info = HumanService._create_default_human_info_dict()
info["phenotype"].update({"gender": 1.0, "age": 0.56, "muscle": t["muscle"], "weight": t["weight"], "height": t["height"], "proportions": 0.5})
if os.environ.get("OLE_FENO"):
    import json as _j
    info["phenotype"].update(_j.loads(os.environ["OLE_FENO"]))
alvos = dict(ROSTO_HOMEM)
alvos.update({
    # ANATOMIA DE ATLETA, conferida no corpo SEM ROUPA (21/11): antes o tronco era um tubo fino,
    # o pescoço um cone, a coxa não tinha massa e a panturrilha era maior que a coxa.
    # Caixa torácica larga e funda, ombro em cima dela, peitoral, dorsal; cintura firme (não de vespa).
    # PORTE (fundador 21/11: "tronco gigante" — jogador é magro e definido). Medido: o ombro estava em
    # 29% da altura (régua: 25–26%) e o corpo tinha 8,6 cabeças (cabeça pequena = tronco parece enorme).
    # Saiu o alargamento da caixa torácica; ombro, dorsal e peitoral caíram pela metade. Hoje: ombro 25%
    # da altura, quadril 71% do ombro, cintura/quadril 0,86, 8,2 cabeças.
    "torso-scale-depth-incr": 0.1,
    "measure-shoulder-dist-incr": max(0.0, t["ombro"] - 0.10), "measure-shoulder-dist-decr": max(0.0, 0.10 - t["ombro"]),
    "torso-vshape-incr": 0.12, "torso-muscle-dorsi-incr": 0.08, "torso-muscle-pectoral-incr": 0.5,   # dorsal quase zero: costas de jogador, não de fisiculturista
    "measure-frontchest-dist-incr": 0.15, "measure-waist-circ-incr": 0.75, "stomach-tone-incr": 0.6,
    # quadril e glúteo de quem corre: sem afinar (afinado, a coxa nascia sem base)
    "measure-hips-circ-decr": 0.3, "hip-scale-horiz-decr": 0.25, "pelvis-tone-incr": 0.5,   # quadril estreito: com o tronco enxuto, o de antes lia como pera de costas
    # pescoço: firme, mas cilindro — não cone
    # (o músculo geral já engrossa o trapézio: aqui é pra AFINAR, senão vira cone da orelha ao ombro)
    "neck-scale-horiz-decr": 0.58 - t["pescoco"] * 0.4, "measure-neck-circ-decr": 0.3, "measure-neck-height-incr": 0.15,
    # braço: bíceps e antebraço com volume
    "l-upperarm-muscle-incr": t["braco"] + 0.12, "r-upperarm-muscle-incr": t["braco"] + 0.12, "measure-upperarm-circ-incr": 0.5,
    "l-lowerarm-muscle-incr": t["braco"] * 0.9, "r-lowerarm-muscle-incr": t["braco"] * 0.9,
    "l-upperarm-shoulder-muscle-incr": 0.2, "r-upperarm-shoulder-muscle-incr": 0.2,
    # perna de jogador: a massa está na COXA (quadríceps e posterior), a panturrilha é menor que ela
    "l-upperleg-muscle-incr": t["coxa"], "r-upperleg-muscle-incr": t["coxa"], "measure-thigh-circ-incr": 0.2,
    "l-upperleg-scale-depth-incr": 0.3, "r-upperleg-scale-depth-incr": 0.3,
    "l-lowerleg-muscle-incr": 0.5, "r-lowerleg-muscle-incr": 0.5,
    "measure-calf-circ-incr": 0.1, "measure-knee-circ-incr": 0.15,
    # Cabeça maior: com a do pacote o corpo tinha 8,6 cabeças (proporção de herói de quadrinho).
    "head-scale-horiz-incr": 0.5, "head-scale-vert-incr": 0.5, "head-scale-depth-incr": 0.5,
    # Braço um pouco mais curto (o padrão do MakeHuman fica comprido e rígido em pose de jogo).
    "measure-upperarm-length-decr": 0.25, "measure-lowerarm-length-decr": 0.2,
    "nipple-point-decr": 1.0, "nipple-size-decr": 0.8,
})
alvos.update(t["rosto"])
# Estudo de proporção sem editar o arquivo: OLE_ALVOS='{"alvo": valor}' sobrepõe os alvos (0 tira).
if os.environ.get("OLE_ALVOS"):
    import json as _j
    alvos.update(_j.loads(os.environ["OLE_ALVOS"]))
alvos = {k: v for k, v in alvos.items() if v}
info["targets"] = [{"target": k, "value": v} for k, v in alvos.items()]
assert len(info["targets"]) > 30, "os alvos do corpo não entraram"
info["rig"] = "mixamo"
info["eyes"] = "low-poly/low-poly.mhclo"
info["eyebrows"] = f"{t['sobrancelha']}/{t['sobrancelha']}.mhclo"
info["teeth"] = "teeth_base/teeth_base.mhclo"
# Cílios (pacote base, CC0): 184 faces com recorte — é a linha escura que dá contorno ao olho.
info["eyelashes"] = "eyelashes01/eyelashes01.mhclo"
# Malha de HOMEM MUSCULOSO (CC0): peito, ombro e abdômen com topologia de homem —
# a padrão tem peito arredondado e polos em volta do mamilo.
info["proxy"] = "" if a.malha == "base" else f"{a.malha}/{a.malha}.proxy"
info["hair"] = f"{CABELO}/{CABELO}.mhclo" if CABELO != "careca" else ""
info["clothes"] = [f"{a.chuteira}/{a.chuteira}.mhclo"]
info["skin_mhmat"] = f"skins/{PELE}/{PELE}.mhmat"
info["skin_material_type"] = "MAKESKIN"
info["eyes_material_type"] = "MAKESKIN"
cfg = HumanService.get_default_deserialization_settings()
cfg.update({"subdiv_levels": 0, "load_clothes": True, "override_rig": "PRESET"})
corpo = HumanService.deserialize_from_dict(info, cfg)
# Cortes extras: cada um vira uma malha "cabelo_<corte>" no mesmo arquivo.
from bl_ext.user_default.mpfb.services.locationservice import LocationService
EXTRAS = [c for c in a.cabelos.split(",") if c and c not in (CABELO, "careca")]
for c in EXTRAS:
    cam = next((d for d in (LocationService.get_user_data(f"hair/{c}/{c}.mhclo"), LocationService.get_mpfb_data(f"hair/{c}/{c}.mhclo")) if os.path.exists(d)), None)
    assert cam, f"corte {c} não achado"
    HumanService.add_mhclo_asset(cam, corpo, asset_type="Hair", subdiv_levels=0, material_type="MAKESKIN")
rig = corpo.parent if corpo.parent and corpo.parent.type == "ARMATURE" else next(o for o in bpy.data.objects if o.type == "ARMATURE")
malhas = [o for o in bpy.data.objects if o.type == "MESH"]
base = corpo  # o corpo-base do MakeHuman (as expressões nascem nele)
proxy = next((o for o in malhas if o is not base and a.malha != "base" and a.malha in o.name), None)


def achar(*pedacos):
    return next((o for o in malhas if o is not corpo and any(p in o.name.lower() for p in pedacos)), None)


sobrancelha, dentes, olhos = achar("eyebrow"), achar("teeth"), achar("low-poly", "high-poly")
cilios = achar("eyelash")
CORTES = [c for c in [CABELO] + EXTRAS if c != "careca"]
cabelos = {c: next((o for o in malhas if c in o.name.lower() and "shoe" not in o.name.lower()), None) for c in CORTES}
assert all(cabelos.values()), f"cabelo faltando: {cabelos}"
if dentes:
    # Dentes: 7 mil triângulos pra um close de boca aberta. Fica ~15% (o mesmo em toda
    # avaliação: o modificador vem ANTES da armadura, então a topologia não depende da pose).
    bpy.context.view_layer.objects.active = dentes
    dz = dentes.modifiers.new("Menos", "DECIMATE")
    dz.ratio = 0.15
    bpy.ops.object.modifier_move_to_index(modifier=dz.name, index=0)
if proxy:
    # A pele vira a malha musculosa; o corpo-base só serve pra medir as expressões e sai.
    for md in list(base.modifiers):
        if md.type == "MASK":
            base.modifiers.remove(md)
print("ATLETA malhas:", [(o.name, len(o.data.vertices)) for o in malhas])

# ── 2. expressões: captura os deslocamentos (antes da pose) ───────────────
UNID = os.path.join(os.path.dirname(TargetService.target_full_path("head-square")), "..", "expression", "units", RACA)
EXPRESSOES = {
    "piscar": ["eye-left-closure", "eye-right-closure"],
    "apertar": ["eye-left-slit", "eye-right-slit"],
    "sobrancelha_baixo": ["eyebrows-left-down", "eyebrows-right-down"],
    "sobrancelha_cima": ["eyebrows-left-up", "eyebrows-right-up"],
    "sobrancelha_triste": ["eyebrows-left-inner-up", "eyebrows-right-inner-up"],
    "boca_aberta": ["mouth-open"],
    "sorriso": ["mouth-corner-puller"],
    "triste": ["mouth-depression"],
    "comprime": ["mouth-compression"],
    "nariz": ["nose-left-elevation", "nose-right-elevation"],
}


def avaliado(o):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    return [v.co.copy() for v in o.evaluated_get(dg).data.vertices]


neutro = avaliado(base)
deltas = {}
for nome, unidades in EXPRESSOES.items():
    chaves = []
    for u in unidades:
        caminho = os.path.normpath(os.path.join(UNID, u + ".target.gz"))
        chaves.append(TargetService.load_target(base, caminho, weight=1.0, name="expr-" + u))
    com = avaliado(base)
    d = {i: com[i] - neutro[i] for i in range(len(neutro)) if (com[i] - neutro[i]).length > 2e-5}
    deltas[nome] = d
    for k in chaves:
        base.shape_key_remove(k)
print("ATLETA expressões:", {k: len(v) for k, v in deltas.items()})

# ── 2b. ROSTO EDITÁVEL (Player Lab): cada controle = dois morph targets de verdade ──
# `f_<controle>_p` (mais) e `f_<controle>_n` (menos), tirados dos alvos do MakeHuman (CC0) em
# cima do rosto já montado. O Player Lab e a partida ligam por nome (src/player-lab/face-engine).
# Deslocamento linear: somar vários controles dá o mesmo que o MakeHuman daria.
_par = lambda n, a_="incr", b_="decr": ([f"{n}-{a_}"], [f"{n}-{b_}"])
_lr = lambda n, a_="incr", b_="decr": ([f"l-{n}-{a_}", f"r-{n}-{a_}"], [f"l-{n}-{b_}", f"r-{n}-{b_}"])
ROSTO = {
    "rosto_largura": _par("head-scale-horiz"), "rosto_comprimento": _par("head-scale-vert"),
    "formato_quadrado": (["head-square"], ["head-oval"]), "formato_redondo": (["head-round"], ["head-rectangular"]),
    "idade": _par("head-age"),
    "testa_altura": _par("forehead-scale-vert"), "testa_frente": _par("forehead-trans", "forward", "backward"),
    "macas": _lr("cheek-bones"), "bochechas": _lr("cheek-volume"),
    "mandibula": _par("chin-bones"), "queixo_largura": _par("chin-width"),
    "queixo_frente": _par("chin-prominent"), "queixo_altura": _par("chin-height"),
    "nariz_tamanho": _par("nose-volume"), "nariz_largura": _par("nose-scale-horiz"), "nariz_comprimento": _par("nose-scale-vert"),
    "nariz_ponte": _par("nose-hump"), "nariz_ponta": _par("nose-point", "up", "down"), "nariz_narinas": _par("nose-nostrils-width"),
    "olhos_tamanho": _lr("eye-scale"), "olhos_distancia": _lr("eye-trans", "out", "in"), "olhos_altura": _lr("eye-trans", "up", "down"),
    "olhos_inclinacao": _lr("eye-corner2", "up", "down"), "palpebras": _lr("eye-eyefold", "down", "up"),
    "sobrancelha_altura": _par("eyebrows-trans", "up", "down"), "sobrancelha_angulo": _par("eyebrows-angle", "up", "down"),
    "boca_largura": _par("mouth-scale-horiz"), "boca_altura": _par("mouth-trans", "up", "down"),
    "labio_superior": _par("mouth-upperlip-volume"), "labio_inferior": _par("mouth-lowerlip-volume"),
    "orelhas_tamanho": _lr("ear-scale"), "orelhas_abertura": _lr("ear-wing"),
}
NOMES_ROSTO = []
if not a.sem_morfos:
    for ctrl, (mais, menos) in ROSTO.items():
        for suf, lista in (("p", mais), ("n", menos)):
            chaves = []
            for u in lista:
                caminho = TargetService.target_full_path(u)
                assert caminho and os.path.exists(caminho), f"alvo de rosto não achado: {u}"
                chaves.append(TargetService.load_target(base, caminho, weight=1.0, name="ft-" + u))
            com = avaliado(base)
            deltas[f"f_{ctrl}_{suf}"] = {i: com[i] - neutro[i] for i in range(len(neutro)) if (com[i] - neutro[i]).length > 2e-5}
            NOMES_ROSTO.append(f"f_{ctrl}_{suf}")
            for k in chaves:
                base.shape_key_remove(k)
    print("ATLETA morphs de rosto:", len(NOMES_ROSTO), "| vértices por morph (mín/máx):",
          min(len(deltas[n]) for n in NOMES_ROSTO), max(len(deltas[n]) for n in NOMES_ROSTO))

# Sobrancelha e dentes acompanham a pele mais próxima; os dentes de baixo, o queixo.
kd = kdtree.KDTree(len(neutro))
for i, p in enumerate(neutro):
    kd.insert(p, i)
kd.balance()

if cilios and olhos and proxy:
    # Cílio de HOMEM: o do pacote é comprido (lê como rímel). Cada ponta recua pra raiz mais
    # próxima — o de cima fica com 45% do comprimento, o de baixo com 20% (quase só a linha).
    _pc = avaliado(cilios)
    if max((_pc[i] - v.co).length for i, v in enumerate(cilios.data.vertices)) < 1e-4:
        # (a malha-base tem pontos auxiliares exatamente onde o cílio nasce: a distância é medida na PELE de verdade)
        _pp = avaliado(proxy) if proxy else neutro
        _kpele = kdtree.KDTree(len(_pp))
        for _i, _p in enumerate(_pp):
            _kpele.insert(_p, _i)
        _kpele.balance()
        _dist = [_kpele.find(p)[2] for p in _pc]
        _LIM = min(_dist) + 0.0012
        _raiz = [i for i, d in enumerate(_dist) if d < _LIM]
        _po = avaliado(olhos)
        _olho_z = sum((p.z for p in _po), 0.0) / len(_po)
        _kr = kdtree.KDTree(len(_raiz))
        for _i in _raiz:
            _kr.insert(_pc[_i], _i)
        _kr.balance()
        for _i, _p in enumerate(_pc):
            if _dist[_i] >= _LIM:
                _r = _kr.find(_p)[0]
                cilios.data.vertices[_i].co = _r + (_p - _r) * (0.45 if _r.z > _olho_z else 0.2)
        _ord = sorted(_dist)
        print("ATLETA cilios: raizes", len(_raiz), "de", len(_pc), "| dist mm", [round(_ord[int(q * (len(_ord) - 1))] * 1000, 2) for q in (0, .25, .5, .75, 1)])
    else:
        print("ATLETA cilios: malha avaliada difere da gravada — sem encurtar")


def deltas_por_proximidade(o, nomes, pontos=None, corte_rosto=1.5e-4):
    """`corte_rosto`: nos morphs de rosto (f_*), deslocamento menor que isso não é gravado
    (0,15 mm na pele, 1 mm no cabelo: invisível, e é o que mantém o arquivo leve)."""
    pts = pontos if pontos is not None else avaliado(o)
    viz = [[j for _, j, _ in kd.find_n(p, 3)] for p in pts]
    out = {}
    zero = Vector((0, 0, 0))
    for nome in nomes:
        d = deltas[nome]
        m = {}
        if d:
            for i, vz in enumerate(viz):
                s = zero.copy()
                for j in vz:
                    s += d.get(j, zero)
                s /= len(vz)
                if s.length > (corte_rosto if nome.startswith("f_") else 2e-5):
                    m[i] = s
        out[nome] = m
    return out


def deltas_rigidos(o, nomes, grupos):
    """Peça que não pode deformar (globo do olho, dentes): cada grupo de pontos anda junto, pela média."""
    pts = avaliado(o)
    macio = deltas_por_proximidade(o, nomes, pts, corte_rosto=2e-5)
    out = {}
    for nome in nomes:
        m = {}
        for idx in grupos(pts):
            if not idx:
                continue
            media = sum((macio[nome].get(i, Vector((0, 0, 0))) for i in idx), Vector((0, 0, 0))) / len(idx)
            if media.length > 2e-5:
                for i in idx:
                    m[i] = media
        out[nome] = m
    return out


deltas_pele = deltas_por_proximidade(proxy, list(deltas)) if proxy else deltas
deltas_sobrancelha = deltas_por_proximidade(sobrancelha, ["sobrancelha_baixo", "sobrancelha_cima", "sobrancelha_triste", "piscar", "apertar"] + NOMES_ROSTO) if sobrancelha else {}
# Cílios: seguem a pálpebra (piscar/apertar) e o rosto editado.
deltas_cilios = deltas_por_proximidade(cilios, ["piscar", "apertar"] + NOMES_ROSTO) if cilios else {}
# Olhos e cabelo acompanham o rosto editado (as chaves entram depois: os olhos ganham o olhar e o cabelo é empurrado pra fora da pele).
deltas_olhos = deltas_rigidos(olhos, NOMES_ROSTO, lambda pts: [[i for i, p in enumerate(pts) if p.x > 0], [i for i, p in enumerate(pts) if p.x <= 0]]) if olhos and NOMES_ROSTO else {}
# Cabelo: morph por corte pesava 1,4 MB por corpo. O cabelo acompanha o formato da cabeça por
# ESCALA em volta do centro do crânio (o jogo aplica na bindMatrix da malha do corte): aqui sai,
# por morph, quanto o couro cabeludo cresce em cada eixo (X largura, Y frente-trás, Z altura no Blender).
ESCALAS_CABELO = {}
if NOMES_ROSTO:
    _topo = max(p.z for p in neutro)
    _couro = [i for i, p in enumerate(neutro) if p.z > _topo - 0.13]
    CENTRO_CRANIO = sum((neutro[i] for i in _couro), Vector((0, 0, 0))) / len(_couro)
    _ext = lambda pts, e: max(p[e] for p in pts) - min(p[e] for p in pts)
    _base_pts = [neutro[i] for i in _couro]
    for nome in NOMES_ROSTO:
        d = deltas[nome]
        _pts = [neutro[i] + d.get(i, Vector((0, 0, 0))) for i in _couro]
        esc = [round(_ext(_pts, e) / _ext(_base_pts, e) - 1.0, 4) for e in range(3)]
        if max(abs(x) for x in esc) > 0.002:
            ESCALAS_CABELO[nome] = esc
deltas_dentes = {}
if dentes:
    pts = avaliado(dentes)
    meio = (max(p.z for p in pts) + min(p.z for p in pts)) / 2
    maiores = sorted(deltas["boca_aberta"].values(), key=lambda v: -v.length)
    topo = maiores[: max(4, len(maiores) // 25)]
    queixo = sum(topo, Vector((0, 0, 0))) / len(topo) * 0.85
    deltas_dentes["boca_aberta"] = {i: queixo for i, p in enumerate(pts) if p.z < meio}
    if NOMES_ROSTO:
        deltas_dentes.update(deltas_rigidos(dentes, NOMES_ROSTO, lambda ps: [list(range(len(ps)))]))

# ── 3. pose T vira repouso ────────────────────────────────────────────────
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
ALVO = {
    "mixamorig:LeftArm": Vector((1, 0, 0)), "mixamorig:LeftForeArm": Vector((1, 0, 0)), "mixamorig:LeftHand": Vector((1, 0, 0)),
    "mixamorig:RightArm": Vector((-1, 0, 0)), "mixamorig:RightForeArm": Vector((-1, 0, 0)), "mixamorig:RightHand": Vector((-1, 0, 0)),
    "mixamorig:LeftUpLeg": Vector((0, 0, -1)), "mixamorig:LeftLeg": Vector((0, 0, -1)),
    "mixamorig:RightUpLeg": Vector((0, 0, -1)), "mixamorig:RightLeg": Vector((0, 0, -1)),
}
mw = rig.matrix_world
for nome, alvo in ALVO.items():
    pb = rig.pose.bones[nome]
    bpy.context.view_layer.update()
    cabeca = mw @ pb.head
    atual = ((mw @ pb.tail) - cabeca).normalized()
    giro = atual.rotation_difference(alvo).to_matrix().to_4x4()
    pb.matrix = mw.inverted() @ (Matrix.Translation(cabeca) @ giro @ Matrix.Translation(-cabeca) @ (mw @ pb.matrix))
# Mão de jogador: dedos levemente fechados no repouso (aberta e reta parecia boneco). Os clipes
# não mexem nos dedos, então eles ficam assim em campo. Na pose T a palma olha pra baixo:
# fechar = girar a ponta pra −Z, em volta do eixo Y do mundo (sinal oposto em cada mão).
for lado, sinal in (("Left", 1.0), ("Right", -1.0)):
    for dedo, angs in (("Index", (0.28, 0.35, 0.25)), ("Middle", (0.3, 0.38, 0.27)), ("Ring", (0.33, 0.4, 0.28)),
                       ("Pinky", (0.36, 0.42, 0.3)), ("Thumb", (0.08, 0.12, 0.1))):
        for i, ang in enumerate(angs, 1):
            nome = f"mixamorig:{lado}Hand{dedo}{i}"
            if nome not in rig.pose.bones:
                continue
            pb = rig.pose.bones[nome]
            bpy.context.view_layer.update()
            cabeca = mw @ pb.head
            giro = Matrix.Rotation(sinal * ang, 4, "Y")
            pb.matrix = mw.inverted() @ (Matrix.Translation(cabeca) @ giro @ Matrix.Translation(-cabeca) @ (mw @ pb.matrix))
bpy.context.view_layer.update()
bpy.ops.object.mode_set(mode="OBJECT")

dg = bpy.context.evaluated_depsgraph_get()
for o in malhas:
    novo = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    if o.data.shape_keys:
        o.shape_key_clear()
    velho = o.data
    o.data = novo
    if velho.users == 0:
        bpy.data.meshes.remove(velho)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode="OBJECT")
for o in malhas:
    m = o.modifiers.new("Armature", "ARMATURE")
    m.object = rig


def por_expressoes(o, tabela):
    """Deslocamentos capturados → shape keys (viram morph targets no GLB)."""
    if not tabela or not any(tabela.values()):
        return
    o.shape_key_add(name="Basis")
    for nome, d in tabela.items():
        if not d:
            continue
        k = o.shape_key_add(name=nome)
        for i, dv in d.items():
            k.data[i].co = o.data.vertices[i].co + dv
        k.value = 0.0


if proxy:
    bpy.data.objects.remove(base)
    malhas = [o for o in malhas if o is not base]
    corpo = proxy
else:
    assert len(corpo.data.vertices) == len(neutro), "a pose mudou a contagem de vértices do corpo"
por_expressoes(corpo, deltas_pele)
if sobrancelha:
    por_expressoes(sobrancelha, deltas_sobrancelha)
if cilios:
    por_expressoes(cilios, deltas_cilios)
if dentes:
    por_expressoes(dentes, deltas_dentes)
if olhos:
    # Olhar: cada globo gira em volta do próprio centro (frente = −Y; a esquerda dele = +X).
    base = [v.co.copy() for v in olhos.data.vertices]
    olhos.shape_key_add(name="Basis")
    centros = {}
    for s in (1, -1):
        lado = [p for p in base if p.x * s > 0]
        centros[s] = sum(lado, Vector((0, 0, 0))) / max(1, len(lado))
    for nome, eixo, ang in (("olhar_esq", "Z", 0.42), ("olhar_dir", "Z", -0.42), ("olhar_cima", "X", -0.3), ("olhar_baixo", "X", 0.3)):
        k = olhos.shape_key_add(name=nome)
        rot = Matrix.Rotation(ang, 3, eixo)
        for i, p in enumerate(base):
            c = centros[1 if p.x > 0 else -1]
            k.data[i].co = c + rot @ (p - c)
        k.value = 0.0
    for nome, d in deltas_olhos.items():
        if d:
            k = olhos.shape_key_add(name=nome)
            for i, dv in d.items():
                k.data[i].co = base[i] + dv
            k.value = 0.0

# ── 4. marcos do corpo ────────────────────────────────────────────────────
osso = lambda n: rig.matrix_world @ rig.data.bones["mixamorig:" + n].head_local
ombro, quadril, joelho, pescoco, coxa_e = osso("LeftArm"), osso("Hips"), osso("LeftLeg"), osso("Neck"), osso("LeftUpLeg")
pele_pts = [corpo.matrix_world @ v.co for v in corpo.data.vertices]
# Gancho (as coxas se encostam no plano do meio, então não dá pra medir pela malha).
gancho = coxa_e.z - 0.085  # da cabeça do fêmur até o gancho
AXILA = ombro.z - 0.105
BARRA = quadril.z - 0.12          # barra da camisa (por fora do calção)
COS = quadril.z + 0.05            # cós do calção (por baixo da camisa)
BARRA_CALCAO = max(gancho - 0.20, joelho.z + 0.10)   # calção de jogador: largo, acaba um palmo acima do joelho
mao = osso("LeftHand")
PUNHO = (mao.x - 0.035) if a.goleiro else ombro.x + 0.155   # goleiro: manga até o pulso
LUVA_X = mao.x - 0.045                                      # goleiro: luva cobre a mão e o pulso
MEIAO_TOPO = joelho.z - 0.07
def _largura(z0, z1, xmax=0.26):
    sel = [abs(p.x) for p in pele_pts if z0 < p.z < z1 and abs(p.x) < xmax]
    return 2 * max(sel) if sel else 0.0
ALTURA = max(p.z for p in pele_pts)
_ombro = 2 * abs(ombro.x) + 0.06          # biacromial ~ entre as cabeças do úmero + deltoide
_peito = _largura(AXILA - 0.06, AXILA - 0.02, ombro.x + 0.02)
_cintura = min(_largura(z, z + 0.02) for z in [quadril.z + 0.06 + 0.02 * i for i in range(8)])
_quadril = _largura(quadril.z - 0.08, quadril.z + 0.02)
print("ATLETA medidas (cm): altura", round(ALTURA * 100), "ombro", round(_ombro * 100), "peito", round(_peito * 100),
      "cintura", round(_cintura * 100), "quadril", round(_quadril * 100),
      "| ombro/altura", round(_ombro / ALTURA, 3), "quadril/ombro", round(_quadril / _ombro, 3), "cintura/quadril", round(_cintura / max(_quadril, 1e-6), 3))
def _perimetro(z, lado_min=0.0, lado_max=0.4):
    f = [(p.x, p.y) for p in pele_pts if abs(p.z - z) < 0.012 and lado_min < p.x < lado_max]
    h = casco(f) if "casco" in globals() else []
    return sum(math.hypot(h[i][0] - h[i - 1][0], h[i][1] - h[i - 1][1]) for i in range(len(h)))
_MEDIR = True
print("ATLETA marcos: ombro", round(ombro.x, 3), round(ombro.z, 3), "axila", round(AXILA, 3), "quadril", round(quadril.z, 3),
      "gancho", round(gancho, 3), "joelho", round(joelho.z, 3), "pescoço", round(pescoco.z, 3))


# GOLA V (como nas referências): na frente desce em V até V_FUNDO; atrás, recorte baixo e redondo.
V_FUNDO = pescoco.z - 0.095
V_INCL = 1.25
FRENTE_PESCOCO = pescoco.y + 0.005   # Blender: frente = −Y


def _linha_da_gola(p, frente):
    """
    Altura da boca da gola em volta do pescoço, CONTÍNUA: a linha da frente (V ou redonda) vira a
    de trás numa faixa de 5 cm no lado do pescoço. Antes trocava de uma pra outra num plano — um
    degrau de 4 cm que aparecia serrilhado no close. O shader usa a mesma conta (uniforme3d.ts).
    """
    ax = abs(p.x)
    u = min(1.0, max(0.0, (p.y - (FRENTE_PESCOCO - 0.025)) / 0.05))
    t = u * u * (3 - 2 * u)                       # 0 = frente, 1 = costas
    dx = max(0.0, ax - 0.06)
    costas = pescoco.z - 0.03 + 60.0 * dx * dx    # atrás: baixa e redonda, fecha no pé do pescoço (abrir mais mostrava a borda da malha no ombro)
    # teto: no lado do pescoço a boca para na altura do pescoço — acima disso quem aparecia era o topo (serrilhado) da malha
    return min(frente(ax) * (1 - t) + costas * t, pescoco.z + 0.004)


def no_decote_v(p, margem=0.0):
    return p.z > _linha_da_gola(p, lambda ax: V_FUNDO + V_INCL * ax) - margem


def no_decote(p, margem=0.0):
    """
    Recorte da MALHA: gola REDONDA alta (a mais fechada). A gola V é aberta depois, no shader, por
    cima desse pano — assim o mesmo corpo veste as duas golas e a borda sai sempre limpa.
    """
    return p.z > _linha_da_gola(p, lambda ax: V_FUNDO + 0.055 + 7.1 * ax * ax) - margem


def regiao(p):
    ax = abs(p.x)
    if no_decote(p, -0.012):   # o pano passa 1,2 cm da linha: quem corta limpo é o shader, a borda da malha fica escondida
        return None
    if BARRA < p.z < pescoco.z + 0.03 and ax < ombro.x + 0.03:
        return "camisa"
    # a manga pega as faces até 5 cm além da boca; o que passa é achatado nela (boca reta, sem o dente dos triângulos)
    if p.z > ombro.z - 0.14 and ombro.x - 0.02 <= ax < PUNHO + 0.05:
        return "camisa"
    return None


def regiao_calcao(p):
    return BARRA_CALCAO < p.z < COS and abs(p.x) < 0.30


Z_CANO = 0.082   # boca da chuteira: cano baixo, abaixo do tornozelo (o tênis do pacote subia até 15 cm)


def regiao_meiao(p):
    # o meião entra na chuteira (antes parava em 10,5 cm e a boca do tênis aparecia serrilhada por cima)
    return 0.055 < p.z < MEIAO_TOPO and abs(p.x) < 0.35


# ── 5. ferramentas de tecido ──────────────────────────────────────────────
def casco(pts):
    """Casco convexo 2D (cadeia monótona)."""
    pts = sorted(set((round(x, 5), round(y, 5)) for x, y in pts))
    if len(pts) < 3:
        return pts
    def meia(seq):
        h = []
        for p in seq:
            while len(h) >= 2 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h
    a_, b_ = meia(pts), meia(reversed(pts))
    return a_[:-1] + b_[:-1]


NT = 72
print('ATLETA perimetros/altura: coxa %.3f (ref 0.30) panturrilha %.3f (ref 0.20) cabecas %.2f' % (_perimetro(gancho - 0.04, 0.005) / ALTURA, max(_perimetro(joelho.z - 0.08 - 0.02 * i, 0.005) for i in range(6)) / ALTURA, ALTURA / (ALTURA - pescoco.z - 0.04)))


def raios_do_casco(pts, cx, cy):
    """Raio do casco convexo em cada direção (NT direções), a partir do centro."""
    h = casco([(x - cx, y - cy) for x, y in pts])
    out = [0.0] * NT
    if len(h) < 3:
        return out
    for k in range(NT):
        th = 2 * math.pi * k / NT
        dx, dy = math.cos(th), math.sin(th)
        melhor = 0.0
        for i in range(len(h)):
            (x1, y1), (x2, y2) = h[i], h[(i + 1) % len(h)]
            ex, ey = x2 - x1, y2 - y1
            den = dx * ey - dy * ex
            if abs(den) < 1e-9:
                continue
            tt = (x1 * ey - y1 * ex) / den
            uu = (x1 * dy - y1 * dx) / den
            if tt > 0 and -1e-6 <= uu <= 1 + 1e-6:
                melhor = max(melhor, tt)
        out[k] = melhor
    return out


DZ = 0.015


def perfil_que_pende(z_topo, z_base, cx, cy, afina, folga, largura_x=None):
    """
    Raio do PANO em volta do tronco, por altura e direção: casco convexo do corpo em
    cada fatia, e de cima pra baixo o pano pende (nunca entra mais que `afina` m/m).
    """
    n = int((z_topo - z_base) / DZ) + 2
    linhas = []
    for j in range(n):
        z = z_topo - j * DZ
        fatia = [(p.x, p.y) for p in pele_pts if abs(p.z - z) < DZ and (largura_x is None or abs(p.x) < largura_x)]
        linhas.append(raios_do_casco(fatia, cx, cy) if len(fatia) >= 8 else None)
    for j in range(n):  # fatias vazias herdam da vizinha
        if linhas[j] is None:
            linhas[j] = next((linhas[i] for i in list(range(j - 1, -1, -1)) + list(range(j + 1, n)) if linhas[i]), [0.12] * NT)
    for j in range(1, n):
        linhas[j] = [max(linhas[j][k], linhas[j - 1][k] - afina * DZ) for k in range(NT)]
    for j in range(n):  # arredonda em volta
        l = linhas[j]
        linhas[j] = [(l[k - 1] + 2 * l[k] + l[(k + 1) % NT]) / 4 + folga for k in range(NT)]

    def raio(z, th):
        fj = min(max((z_topo - z) / DZ, 0), n - 1.001)
        j = int(fj)
        fk = (th % (2 * math.pi)) / (2 * math.pi) * NT
        k = int(fk) % NT
        a0 = linhas[j][k] + (linhas[j][(k + 1) % NT] - linhas[j][k]) * (fk - int(fk))
        a1 = linhas[j + 1][k] + (linhas[j + 1][(k + 1) % NT] - linhas[j + 1][k]) * (fk - int(fk))
        return a0 + (a1 - a0) * (fj - j)
    return raio


suave = lambda x, a_, b_: 0.0 if x <= a_ else 1.0 if x >= b_ else (lambda u: u * u * (3 - 2 * u))((x - a_) / (b_ - a_))
_tr = [p.y for p in pele_pts if AXILA - 0.25 < p.z < AXILA and abs(p.x) < ombro.x]
tronco_y = sum(_tr) / max(1, len(_tr))
braco_y, braco_z = ombro.y, ombro.z


def faces_da_regiao(teste):
    bm_ = bmesh.new()
    bm_.from_mesh(corpo.data)
    idx = [f.index for f in bm_.faces if all(teste(corpo.matrix_world @ v.co) for v in f.verts)]
    bm_.free()
    return idx


def nova_peca(nome, faces):
    peca = corpo.copy()
    peca.data = corpo.data.copy()
    peca.name = nome
    bpy.context.collection.objects.link(peca)
    if peca.data.shape_keys:
        peca.shape_key_clear()
    bm_ = bmesh.new()
    bm_.from_mesh(peca.data)
    bm_.faces.ensure_lookup_table()
    manter = set(faces)
    bmesh.ops.delete(bm_, geom=[f for f in bm_.faces if f.index not in manter], context="FACES")
    bm_.normal_update()
    return peca, bm_


def alisar(bm_, vezes, borda=3):
    miolo = [v for v in bm_.verts if not v.is_boundary]
    for _ in range(vezes):
        bmesh.ops.smooth_vert(bm_, verts=miolo, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bd = [v for v in bm_.verts if v.is_boundary]
    for _ in range(borda):
        for v in bd:
            viz = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(viz) == 2:
                v.co = v.co * 0.5 + (viz[0].co + viz[1].co) * 0.25


def borda_guardada(peca, aneis):
    """Grupo com a borda aberta (barra, manga, gola) e `aneis` anéis em volta: a decimação não mexe ali."""
    bm2 = bmesh.new()
    bm2.from_mesh(peca.data)
    perto = {v for v in bm2.verts if v.is_boundary}
    for _ in range(aneis):
        perto |= {e.other_vert(v) for v in list(perto) for e in v.link_edges}
    idx = [v.index for v in perto]
    bm2.free()
    g = peca.vertex_groups.new(name="_guardar")
    g.add(idx, 1.0, "REPLACE")
    return g


def serrilhado(peca, z_max):
    """Quanto a linha da barra sobe e desce de um vértice pro vizinho (mm, média)."""
    bm2 = bmesh.new()
    bm2.from_mesh(peca.data)
    mw = peca.matrix_world
    saltos = []
    for e in bm2.edges:
        if e.is_boundary:
            z1, z2 = (mw @ e.verts[0].co).z, (mw @ e.verts[1].co).z
            if max(z1, z2) < z_max:
                saltos.append(abs(z1 - z2))
    bm2.free()
    return 1000 * sum(saltos) / max(1, len(saltos)), len(saltos)


def dobra_da_borda(peca, espessura):
    """
    Pano tem espessura: toda borda aberta (barra, boca da manga, gola, boca do calção) ganha uma
    dobra pra dentro. Sem isso a roupa lê como papel — é o detalhe que mais separa das referências.
    """
    bm2 = bmesh.new()
    bm2.from_mesh(peca.data)
    bm2.normal_update()
    mw_ = peca.matrix_world
    # a gola fica sem dobra: o recorte em V é fino e a dobra aparecia como dentes no close
    na_gola = lambda v: (mw_ @ v.co).z > pescoco.z - 0.13 and abs((mw_ @ v.co).x) < 0.11
    borda = [e for e in bm2.edges if e.is_boundary and not (na_gola(e.verts[0]) and na_gola(e.verts[1]))]
    nrm = {v: v.normal.copy() for e in borda for v in e.verts}
    r = bmesh.ops.extrude_edge_only(bm2, edges=borda)
    novos = [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]
    # o vértice novo nasce em cima do velho: acha o par pela aresta que liga os dois
    for v in novos:
        par = next((e.other_vert(v) for e in v.link_edges if e.other_vert(v) in nrm), None)
        if par is not None:
            v.co = par.co - nrm[par] * espessura
    bm2.normal_update()
    bm2.to_mesh(peca.data)
    bm2.free()
    for pol in peca.data.polygons:
        pol.use_smooth = True


def fechar_peca(peca, bm_, subdividir, reduzir=0.5, guardar_borda=0, dobra=0.0):
    bm_.to_mesh(peca.data)
    bm_.free()
    peca.data.materials.clear()
    # Pintado no shader pela posição de repouso: sem UV a malha fica contínua (sem vinco nas costuras).
    while peca.data.uv_layers:
        peca.data.uv_layers.remove(peca.data.uv_layers[0])
    for pol in peca.data.polygons:
        pol.use_smooth = True
    bpy.context.view_layer.objects.active = peca
    for o in bpy.data.objects:
        o.select_set(o is peca)
    if subdividir:
        sub = peca.modifiers.new("Sub", "SUBSURF")
        sub.levels = sub.render_levels = 1
        bpy.ops.object.modifier_move_to_index(modifier=sub.name, index=0)
        bpy.ops.object.modifier_apply(modifier=sub.name)
        # A subdivisão alisa o caimento; metade dos triângulos já guarda a curva.
        if reduzir < 1.0:
            dm = peca.modifiers.new("Menos", "DECIMATE")
            dm.ratio = reduzir
            # Sem isso a decimação comia a borda aberta e a barra virava serrote no close.
            if guardar_borda:
                dm.vertex_group = borda_guardada(peca, guardar_borda).name
                dm.invert_vertex_group, dm.vertex_group_factor = True, 1000.0
            bpy.ops.object.modifier_apply(modifier=dm.name)
            # pelo nome: a referência ao grupo fica velha depois do apply (e apagava o do quadril)
            if peca.vertex_groups.get("_guardar"):
                peca.vertex_groups.remove(peca.vertex_groups["_guardar"])
    if dobra:
        dobra_da_borda(peca, dobra)
    wn = peca.modifiers.new("Normais", "WEIGHTED_NORMAL")
    wn.mode, wn.weight = "FACE_AREA", 100
    bpy.ops.object.modifier_move_to_index(modifier=wn.name, index=0)
    bpy.ops.object.modifier_apply(modifier=wn.name)


# O pano do calção é calculado ANTES da camisa: a camisa justa precisa passar por fora do cós.
_q = [p.y for p in pele_pts if gancho < p.z < COS]
quadril_y = sum(_q) / max(1, len(_q))
pano_c = perfil_que_pende(COS + 0.02, BARRA_CALCAO - 0.03, 0.0, quadril_y, afina=0.30, folga=0.0, largura_x=0.30)
folga_calcao = lambda z: 0.004 + 0.007 * suave(COS - z, 0.0, 0.10) + 0.012 * suave(gancho - z, 0.0, 0.20)   # barra mais solta (o alvo tem calção de jogo, não bermuda justa)


# ── 6. camisa ─────────────────────────────────────────────────────────────
faces_camisa = faces_da_regiao(lambda p: regiao(p) == "camisa")
camisa, bm = nova_peca("camisa", faces_camisa)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs(v.co.x) >= PUNHO for v in f.verts)], context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bm.normal_update()
for v in bm.verts:
    if abs(v.co.x) > PUNHO:
        v.co.x = math.copysign(PUNHO, v.co.x)
# afina baixa: a barra cai quase reta, um pouco solta sobre o quadril (0,4 recolhia pra dentro; 0,12 virava barril).
# Nos LADOS a camisa cai quase reta do peito à barra (afina 0,10); na FRENTE e nas COSTAS acompanha o
# corpo (0,26) — reta em toda a volta, o peitoral virava uma barriga falsa na altura do umbigo.
_pano_reto = perfil_que_pende(AXILA + 0.03, BARRA - 0.03, 0.0, tronco_y, afina=0.10, folga=0.011, largura_x=ombro.x + 0.04)
_pano_justo = perfil_que_pende(AXILA + 0.03, BARRA - 0.03, 0.0, tronco_y, afina=0.26, folga=0.011, largura_x=ombro.x + 0.04)
_pano_frente = perfil_que_pende(AXILA + 0.03, BARRA - 0.03, 0.0, tronco_y, afina=0.55, folga=0.011, largura_x=ombro.x + 0.04)
def pano(z, th):
    lado = math.cos(th) ** 2
    # na frente o pano volta pro abdômen depois do peitoral (0,55): caindo reto do peito, de perfil era barriga
    corpo_ = _pano_frente(z, th) if math.sin(th) < 0 else _pano_justo(z, th)
    return corpo_ + (_pano_reto(z, th) - corpo_) * lado   # 0,10: com o tronco enxuto a camisa cai quase reta do peito à barra (0,26 colava na cintura como segunda pele)
# Quanto o braço "segura" a manga: o maior raio do braço do ombro até ali.
raio_braco = {}
for p in pele_pts:
    d = abs(p.x) - ombro.x
    # só o BRAÇO (a partir de 3 cm do ombro, e acima da axila): tronco e deltoide não contam
    if 0.03 < d < 0.22 and p.z > braco_z - 0.085:
        k = int((d + 0.03) / 0.02)
        raio_braco[k] = max(raio_braco.get(k, 0.0), math.hypot(p.y - braco_y, p.z - braco_z))
acum, pende_manga = 0.0, {}
for k in sorted(raio_braco):
    # manga longa (goleiro): solta no braço, mas acompanha o antebraço afinando (senão vira balão)
    # corte atlético (fundador 21/11: "inflado, cara de futebol americano"): a manga acompanha o braço
    acum = max(acum - 0.014, raio_braco[k])
    pende_manga[k] = acum
for v in bm.verts:
    p = v.co
    ax = abs(p.x)
    # ombros/gola: justo (1,2 cm fazia ombreira)
    novo = p + v.normal * 0.006
    # tronco: pende do peito/costas
    w_t = suave(AXILA + 0.03 - p.z, 0.0, 0.07) * (1.0 - suave(ax, ombro.x + 0.0, ombro.x + 0.05))
    if w_t > 0:
        th = math.atan2(p.y - tronco_y, p.x)
        r_atual = math.hypot(p.x, p.y - tronco_y)
        r_pano = max(pano(p.z, th) + 0.010 * suave(AXILA - p.z, 0.22, 0.40), r_atual + 0.005)
        # PEITORAL (fundador 21/11: "ainda não está atlético"): na faixa do peito, e só na frente, o pano
        # assenta no músculo em vez de fazer ponte reta entre os dois lados — aparece a placa do
        # peitoral e a linha do meio, como em camisa de jogo.
        na_frente = suave(-(p.y - tronco_y), 0.0, 0.05)
        no_peito = suave(AXILA + 0.02 - p.z, 0.0, 0.04) * (1.0 - suave(AXILA - p.z, 0.10, 0.17))
        r_pano += (max(r_atual + 0.006, r_pano - 0.02) - r_pano) * 0.75 * na_frente * no_peito
        alvo = Vector((math.cos(th) * r_pano, tronco_y + math.sin(th) * r_pano, p.z))
        novo = novo.lerp(alvo, w_t)
    # por cima do calção: do cós pra baixo a camisa nunca fica por dentro dele
    if p.z < COS + 0.04 and ax < ombro.x + 0.05:
        th_c = math.atan2(novo.y - quadril_y, novo.x)
        r_c = pano_c(p.z, th_c) + folga_calcao(p.z) + 0.007
        r_n = math.hypot(novo.x, novo.y - quadril_y)
        if r_n < r_c:
            k_c = suave(COS + 0.04 - p.z, 0.0, 0.03)
            r_n += (r_c - r_n) * k_c
            novo = Vector((math.cos(th_c) * r_n, quadril_y + math.sin(th_c) * r_n, novo.z))
    # manga: tubo que pende do deltoide e abre no punho
    d = ax - ombro.x
    w_m = suave(d, 0.02, 0.08) * suave(p.z, AXILA - 0.03, AXILA + 0.02)
    if w_m > 0:
        ry, rz = p.y - braco_y, p.z - braco_z
        rho = math.hypot(ry, rz) or 1e-6
        k = int((d + 0.03) / 0.02)
        base_r = pende_manga.get(k, pende_manga[min(pende_manga)] if pende_manga else 0.055)
        if a.goleiro:
            # punho elástico: justo nos últimos ~8 cm antes da luva
            fim = PUNHO - ombro.x
            # solta, mas nunca mais de 1,6 cm além do braço (pendendo do deltoide até o punho virava balão)
            alvo_r = max(rho + 0.005, min(base_r + 0.002, rho + 0.016))
            alvo_r += (rho + 0.004 - alvo_r) * suave(d, fim - 0.10, fim - 0.03)
        else:
            alvo_r = max(rho + 0.013, base_r + 0.008 + 0.003 * suave(d, 0.08, 0.155))   # 4 mm deixava o tríceps furar a manga
        alvo = Vector((p.x, braco_y + ry / rho * alvo_r, braco_z + rz / rho * alvo_r))
        novo = novo.lerp(alvo, w_m)
    v.co = novo
alisar(bm, 5, borda=8)
# Camisa decimada a 40% (paga o calção sem decimação: fica tudo < 24 mil polígonos),
# mas a borda aberta e 2 anéis em volta ficam intactos: a barra sai lisa.
fechar_peca(camisa, bm, subdividir=True, reduzir=0.4, guardar_borda=2, dobra=0.006)
print("[barra] serrilhado da camisa: %.1f mm em %d arestas" % serrilhado(camisa, BARRA + 0.06))


def peso_da_coxa_pro_quadril(peca, ate_z):
    """
    A barra da camisa herdava o peso do osso da COXA (copiado da pele): no chute a perna subia
    e esticava a barra — de costas parecia um barril. Abaixo de `ate_z` o pano passa a seguir
    só o quadril e a coluna (a camisa cai sobre a coxa, não gruda nela).
    """
    vg = peca.vertex_groups
    quadril_g = vg.get("mixamorig:Hips") or vg.new(name="mixamorig:Hips")
    coxas = [g for g in (vg.get("mixamorig:LeftUpLeg"), vg.get("mixamorig:RightUpLeg")) if g]
    idx = {g.index for g in coxas}
    for v in peca.data.vertices:
        soma = sum(ge.weight for ge in v.groups if ge.group in idx)
        if soma > 0:
            quadril_g.add([v.index], soma, "ADD")
    for g in coxas:
        vg.remove(g)


peso_da_coxa_pro_quadril(camisa, BARRA + 0.2)

# ── 7. calção ─────────────────────────────────────────────────────────────
# PEÇA DE ROUPA CONSTRUÍDA (fundador 21/11: "resolver o espaço dos genitais pra não ter um buraco").
# Antes o calção era a pele das coxas empurrada pra fora: dois tubos que nasciam no gancho do CORPO,
# e o vão entre eles lia como buraco. Calção de verdade (PES/FIFA) é um pano só da cintura até o
# FUNDILHO, que fica uns 7 cm ABAIXO do gancho do corpo; só dali pra baixo vira duas pernas
# largas, costuradas uma na outra pelo meio. A frente é pano contínuo: não existe buraco possível.
_q = [p.y for p in pele_pts if gancho < p.z < COS]
quadril_y = sum(_q) / max(1, len(_q))
Z_FORQ = gancho - 0.075
pano_c = perfil_que_pende(COS + 0.02, BARRA_CALCAO - 0.03, 0.0, quadril_y, afina=0.30, folga=0.0, largura_x=0.30)
perna = {}
for s in (1, -1):
    anel = [p for p in pele_pts if p.x * s > 0.01 and gancho - 0.05 < p.z < gancho - 0.01 and abs(p.x) < 0.3]
    cx = sum(p.x for p in anel) / len(anel)
    cy = sum(p.y for p in anel) / len(anel)
    perna[s] = (cx, cy, max(math.hypot(p.x - cx, p.y - cy) for p in anel) + 0.012)

CH, CM = 26, 7          # meia volta do cós e pontos da costura do fundilho
C_DZ = 0.014
FENDA = 0.0005        # as duas pernas nascem encostadas (4 mm deixava um vão no gancho; cruzadas, um degrau)


def ponto_calcao(z, i):
    th = -math.pi / 2 + math.pi * i / CH      # i=0 frente-meio, CH = costas-meio
    # cós com elástico (justo), abre até o quadril e ganha roda na barra; pregas leves de pano que cai
    folga = folga_calcao(z)
    folga += 0.0018 * suave(gancho + 0.04 - z, 0.0, 0.2) * math.sin(9 * th + 0.7)
    r = pano_c(z, th) + folga
    return Vector((math.cos(th) * r, quadril_y + math.sin(th) * r, z))


def dentro_da_coxa(z):
    """Onde começa a coxa, do meio pra fora, nesta altura (parado, de pernas abertas)."""
    xs = [abs(p.x) for p in pele_pts if abs(p.z - z) < 0.012 and abs(p.x) < 0.3]
    return min(xs) if xs else 0.0


_zs_topo, z = [], COS + 0.02
while z > Z_FORQ + C_DZ * 0.5:
    _zs_topo.append(z)
    z -= C_DZ
_zs_topo.append(Z_FORQ)
_zs_perna, z = [], Z_FORQ - C_DZ
while z > BARRA_CALCAO + C_DZ * 0.5:
    _zs_perna.append(z)
    z -= C_DZ
_zs_perna.append(BARRA_CALCAO)

bm = bmesh.new()
_linhas = [[bm.verts.new(ponto_calcao(z, i)) for i in range(2 * CH)] for z in _zs_topo]
for a_, b_ in zip(_linhas, _linhas[1:]):
    for i in range(2 * CH):
        bm.faces.new((a_[i], a_[(i + 1) % (2 * CH)], b_[(i + 1) % (2 * CH)], b_[i]))
_forq = _linhas[-1]
_fc, _bc = _forq[0], _forq[CH]
# costura do fundilho: da frente pras costas, por baixo, com uma barriga leve
_cost = [bm.verts.new(_fc.co.lerp(_bc.co, (m + 1) / (CM + 1)) + Vector((0, 0, -0.008 * math.sin(math.pi * (m + 1) / (CM + 1)))))
         for m in range(CM)]
for s in (1, -1):
    arco = _forq[1:CH] if s == 1 else [_forq[2 * CH - i] for i in range(1, CH)]
    ant = [_fc] + arco + [_bc] + _cost[::-1]
    xin_ant = FENDA
    for z in _zs_perna:
        # a parede de dentro acompanha a coxa (1,4 cm de folga) e nunca volta pro meio
        xin = max(xin_ant, FENDA, min(dentro_da_coxa(z) - 0.014, FENDA + 0.06 * (Z_FORQ - z)))
        xin_ant = xin
        pf, pb = ponto_calcao(z, 0), ponto_calcao(z, CH)
        xo = abs(ponto_calcao(z, CH // 2).x)
        mapa = lambda P: Vector((s * (xin + abs(P.x) * (xo - xin) / xo), P.y, z))
        pts = [mapa(pf)] + [mapa(ponto_calcao(z, i if s == 1 else 2 * CH - i)) for i in range(1, CH)] + [mapa(pb)]
        for m in range(CM):
            tt = (m + 1) / (CM + 1)
            # parede de dentro: das costas pra frente, um pouco abaulada pra fora da coxa
            pts.append(Vector((s * xin, pb.y + (pf.y - pb.y) * tt, z)))
        at = [bm.verts.new(p) for p in pts]
        n_ = len(ant)
        for i in range(n_):
            bm.faces.new((ant[i], ant[(i + 1) % n_], at[(i + 1) % n_], at[i]))
        ant = at
bm.verts.ensure_lookup_table()
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
calcao = corpo.copy()
calcao.data = bpy.data.meshes.new("calcao")
calcao.name = "calcao"
bpy.context.collection.objects.link(calcao)
alisar(bm, 3)


# Calção sem decimação: na barra (borda aberta) ela serrilhava a linha do tecido.
fechar_peca(calcao, bm, subdividir=True, reduzir=0.55, guardar_borda=2, dobra=0.006)


def pesos_da_pele(peca):
    """Peça construída não nasce com esqueleto: copia os pesos do ponto mais próximo da pele."""
    md = peca.modifiers.new("Pesos", "DATA_TRANSFER")
    md.object = corpo
    md.use_vert_data = True
    md.data_types_verts = {"VGROUP_WEIGHTS"}
    md.vert_mapping = "POLYINTERP_NEAREST"
    md.layers_vgroup_select_src, md.layers_vgroup_select_dst = "ALL", "NAME"
    bpy.context.view_layer.objects.active = peca
    for o in bpy.data.objects:
        o.select_set(o is peca)
    bpy.ops.object.modifier_move_to_index(modifier=md.name, index=0)
    bpy.ops.object.datalayout_transfer(modifier=md.name)
    bpy.ops.object.modifier_apply(modifier=md.name)
    # cada perna do calção só conhece a própria coxa (junto do meio o ponto mais próximo era a outra)
    vg = peca.vertex_groups
    quadril_g = vg.get("mixamorig:Hips") or vg.new(name="mixamorig:Hips")
    for nome, lado in (("mixamorig:LeftUpLeg", 1), ("mixamorig:RightUpLeg", -1)):
        g = vg.get(nome)
        if not g:
            continue
        for v in peca.data.vertices:
            if (peca.matrix_world @ v.co).x * lado < -0.0005:
                for ge in v.groups:
                    if ge.group == g.index and ge.weight > 0:
                        quadril_g.add([v.index], ge.weight, "ADD")
                        g.add([v.index], 0.0, "REPLACE")
    # nada de joelho/canela no calção
    for nome in ("mixamorig:LeftLeg", "mixamorig:RightLeg"):
        g = vg.get(nome)
        if not g:
            continue
        cx_ = vg.get(nome.replace("Leg", "UpLeg"))
        for v in peca.data.vertices:
            for ge in v.groups:
                if ge.group == g.index and ge.weight > 0:
                    if cx_:
                        cx_.add([v.index], ge.weight, "ADD")
                    g.add([v.index], 0.0, "REPLACE")


pesos_da_pele(calcao)


def assento_no_quadril(peca, z_alto, z_baixo, resto):
    """
    O assento do calção herdava o peso da COXA da pele: no chute a perna ia pra trás e
    levava o pano do glúteo junto — de costas virava uma bola. Calção de verdade: o assento
    segue a pelve, só a boca da perna segue a coxa. De z_alto pra cima a coxa fica com
    `resto` do peso; abaixo de z_baixo, com tudo; no meio, transição suave.
    """
    vg = peca.vertex_groups
    quadril_g = vg.get("mixamorig:Hips") or vg.new(name="mixamorig:Hips")
    coxas = [g for g in (vg.get("mixamorig:LeftUpLeg"), vg.get("mixamorig:RightUpLeg")) if g]
    for v in peca.data.vertices:
        z = (peca.matrix_world @ v.co).z
        fica = resto + (1.0 - resto) * (1.0 - suave(z, z_baixo, z_alto))
        if fica >= 0.999:
            continue
        pesos = [(g, ge.weight) for ge in v.groups for g in coxas if ge.group == g.index and ge.weight > 0]
        for g, w in pesos:
            sai = w * (1.0 - fica)
            g.add([v.index], w - sai, "REPLACE")
            quadril_g.add([v.index], sai, "ADD")


# do cós até 2 cm acima do gancho: a coxa guarda 20%; a perna do calção (abaixo do gancho) é toda dela
assento_no_quadril(calcao, gancho + 0.06, gancho - 0.04, resto=0.2)


def fundilho_no_quadril(peca, no_gancho=0.8, na_barra=0.0):
    """
    O lado de dentro das pernas do calção (o fundilho, que agora encosta no meio) seguia a coxa
    inteira: quando a perna abria ou ia à frente, ele rasgava um buraco junto do gancho. Pano de
    verdade faz ponte: o lado de dentro segue o quadril com `no_gancho` do peso da coxa junto do
    gancho, caindo até `na_barra` na barra (parado de pernas abertas o arco subia até o gancho);
    o lado de fora da perna segue a coxa inteiro.
    """
    vg = peca.vertex_groups
    quadril_g = vg.get("mixamorig:Hips") or vg.new(name="mixamorig:Hips")
    coxas = {g.index: g for g in (vg.get("mixamorig:LeftUpLeg"), vg.get("mixamorig:RightUpLeg")) if g}
    for v in peca.data.vertices:
        w = peca.matrix_world @ v.co
        if w.z > gancho + 0.02 or abs(w.x) < 0.0005:
            continue
        s_ = 1 if w.x > 0 else -1
        cx, cy, _ = perna[s_]
        rx, ry = w.x - cx, w.y - cy
        dentro = max(0.0, -rx / (math.hypot(rx, ry) or 1e-6) * s_)
        t = min(1.0, max(0.0, (gancho - w.z) / (gancho - BARRA_CALCAO)))
        k = suave(dentro, 0.45, 0.95) * (no_gancho + (na_barra - no_gancho) * t)
        if k <= 0:
            continue
        pesos = [(coxas[ge.group], ge.weight) for ge in v.groups if ge.group in coxas and ge.weight > 0]
        for g, wt in pesos:
            g.add([v.index], wt * (1.0 - k), "REPLACE")
            quadril_g.add([v.index], wt * k, "ADD")


fundilho_no_quadril(calcao)


def meio_no_quadril(peca, largura=0.065):
    """
    A frente e as costas do calção, junto do meio, seguiam cada uma a sua coxa: parado com uma perna
    à frente da outra, os dois lados andavam em sentidos opostos e o pano fazia uma prega em envelope
    bem no fundilho. O painel do meio segue o quadril (inteiro no meio, nada a `largura` do meio; e
    menos na barra, que precisa acompanhar a perna).
    """
    vg = peca.vertex_groups
    quadril_g = vg.get("mixamorig:Hips") or vg.new(name="mixamorig:Hips")
    coxas = {g.index: g for g in (vg.get("mixamorig:LeftUpLeg"), vg.get("mixamorig:RightUpLeg")) if g}
    for v in peca.data.vertices:
        w = peca.matrix_world @ v.co
        t = min(1.0, max(0.0, (gancho - w.z) / (gancho - BARRA_CALCAO)))
        # 0,55 soltava a parede de dentro na barra: parado de perna aberta sobrava um vão escuro entre as pernas
        k = (1.0 - suave(abs(w.x), 0.012, largura)) * (0.95 - 0.28 * t)
        if k <= 0:
            continue
        for ge in list(v.groups):
            if ge.group in coxas and ge.weight > 0:
                wt = ge.weight
                coxas[ge.group].add([v.index], wt * (1.0 - k), "REPLACE")
                quadril_g.add([v.index], wt * k, "ADD")


meio_no_quadril(calcao)

# ── 8. meião ──────────────────────────────────────────────────────────────
# A pele da panturrilha tem triângulos grandes: escolhendo só as faces inteiras abaixo da boca, a borda
# de cima saía no desenho deles (um dente de 4 cm atrás). Entram as faces até 7 cm acima; o que passa
# da boca é achatado na altura dela — a boca sai reta em volta da perna.
faces_meiao = faces_da_regiao(lambda p: 0.055 < p.z < MEIAO_TOPO + 0.07 and abs(p.x) < 0.35)
meiao, bm = nova_peca("meiao", faces_meiao)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z >= MEIAO_TOPO for v in f.verts)], context="FACES")
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bm.normal_update()
for v in bm.verts:
    v.co.z = min(v.co.z, MEIAO_TOPO)
for v in bm.verts:
    z = v.co.z
    # justo na canela; ELÁSTICO marcado nos 2,5 cm de cima (um degrau de 4 mm)
    # 8 mm: com a panturrilha de atleta, 5 mm deixava a pele furar o canhão do meião
    # cano a 11 mm; faixa do elástico 3 mm mais grossa; a boca MORDE a perna (4 mm) — antes ficava
    # a 15 mm da pele e, de perto, o meião parecia um tubo solto em volta da canela
    v.co += v.normal * (0.011 + 0.003 * suave(z, MEIAO_TOPO - 0.04, MEIAO_TOPO - 0.032)
                        - 0.002 * suave(z, MEIAO_TOPO - 0.016, MEIAO_TOPO - 0.002))   # mordida de 2 mm (com 6 mm a panturrilha furava o elástico por trás)
# O meião ENTRA na chuteira. A malha de pele não existe abaixo de ~15 cm (o calçado do pacote a
# esconde), então o cano do meião é construído: a borda de baixo desce em anéis até dentro da boca,
# afinando pro tornozelo, e passa a seguir o osso do pé (senão a chuteira girava e o meião ficava).
_dl = bm.verts.layers.deform.verify()
for _s, _lado in ((1, "Left"), (-1, "Right")):
    _torn = osso(_lado + "Foot")
    _g_pe = meiao.vertex_groups.get("mixamorig:" + _lado + "Foot")
    _bd = [e for e in bm.edges if e.is_boundary and all(v.co.z < 0.3 and v.co.x * _s > 0 for v in e.verts)]
    if not _bd or _g_pe is None:
        continue
    _cx, _cy = _torn.x, _torn.y + 0.006
    for _z in (0.135, 0.115, 0.095, 0.078, 0.062, 0.048):
        _r = bmesh.ops.extrude_edge_only(bm, edges=_bd)
        _nv = [g for g in _r["geom"] if isinstance(g, bmesh.types.BMVert)]
        _bd = [g for g in _r["geom"] if isinstance(g, bmesh.types.BMEdge) and all(v in _nv for v in g.verts)]
        for v in _nv:
            if v.co.z <= _z:
                continue
            dx, dy = v.co.x - _cx, v.co.y - _cy
            th = math.atan2(dy, dx)
            # tornozelo: mais fundo que largo (tendão atrás, peito do pé na frente)
            alvo_r = 1.0 / math.sqrt((math.cos(th) / 0.038) ** 2 + (math.sin(th) / 0.047) ** 2)
            d = math.hypot(dx, dy) or 1e-6
            d2 = d + (alvo_r - d) * 0.75
            v.co = Vector((_cx + dx / d * d2, _cy + dy / d * d2, _z))
            k = 1.0 - suave(_z, _torn.z - 0.01, _torn.z + 0.04)
            if k > 0:
                for g_ in list(v[_dl].keys()):
                    v[_dl][g_] = v[_dl][g_] * (1.0 - k)
                v[_dl][_g_pe.index] = v[_dl].get(_g_pe.index, 0.0) + k
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
alisar(bm, 1)
fechar_peca(meiao, bm, subdividir=True, reduzir=1.0)

luva = None
if a.goleiro:
    luva, bm = nova_peca("luva", faces_da_regiao(lambda p: abs(p.x) > LUVA_X and p.z > ombro.z - 0.12))
    # Luva de látex: volume de verdade na mão (não mão pintada) e punho grosso no pulso.
    for v in bm.verts:
        ax = abs(v.co.x)
        punho = 1.0 - suave(ax, LUVA_X + 0.035, LUVA_X + 0.05)
        v.co += v.normal * (0.009 + 0.007 * punho)
    alisar(bm, 2, borda=2)
    fechar_peca(luva, bm, subdividir=False)

# ── 9. a pele coberta sai (fica 4–6 cm por dentro das barras, e o decote) ──
def coberta(p):
    ax = abs(p.x)
    # atrás e no lado do pescoço a pele fica só 1,5 cm por dentro da gola (com 3,5 cm o trapézio furava o pano no close)
    _tras = min(1.0, max(0.0, (p.y - (FRENTE_PESCOCO - 0.025)) / 0.05))
    if BARRA + 0.05 < p.z < pescoco.z + 0.04 and ax < ombro.x + 0.03 and not no_decote_v(p, 0.035 - 0.02 * _tras):
        return True
    # manga justa: a pele do braço fica só 2,5 cm por dentro da boca (com 5 cm o tríceps furava o pano)
    if p.z > ombro.z - 0.14 and ombro.x - 0.02 <= ax < PUNHO - (0.05 if a.goleiro else 0.025):
        return True
    if BARRA_CALCAO + 0.04 < p.z < COS + 0.06 and ax < 0.30:
        return True
    # Lado de dentro da coxa: o fundilho agora vai até o meio e segue mais o quadril; a pele que
    # ficava ali (7 cm acima da barra) aparecia pela fenda e furava o pano quando a perna abria.
    if BARRA_CALCAO + 0.015 < p.z < gancho and ax < 0.30:
        cx, cy, _ = perna[1 if p.x > 0 else -1]
        rx, ry = p.x - cx, p.y - cy
        if -rx / (math.hypot(rx, ry) or 1e-6) * (1 if p.x > 0 else -1) > 0.0:
            return True
    # do topo do meião até o chão: o pé fica todo dentro da chuteira (ela é afilada depois)
    # até 5 mm da boca: com a boca justa, a pele que sobrava por baixo furava o elástico (serrilhado de costas)
    if p.z < MEIAO_TOPO - 0.005 and ax < 0.35:
        return True
    if a.goleiro and ax > LUVA_X + 0.03 and p.z > ombro.z - 0.12:
        return True
    return False


if not a.nu:
    bm = bmesh.new()
    bm.from_mesh(corpo.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(coberta(corpo.matrix_world @ v.co) for v in f.verts)], context="FACES")
    bm.to_mesh(corpo.data)
    bm.free()
else:
    for _o in (camisa, calcao, meiao, luva):
        if _o:
            bpy.data.objects.remove(_o)
    camisa = calcao = meiao = luva = None

# O cabelo do pacote é justo no crânio: com a cabeça mais larga a pele atravessava
# (o jogador saía careca). Empurra cada ponto do cabelo pra fora do couro cabeludo.
pele_agora = [corpo.matrix_world @ v.co for v in corpo.data.vertices]
for cabelo_obj in cabelos.values():
    pele_agora = [corpo.matrix_world @ v.co for v in corpo.data.vertices]
    kdp = kdtree.KDTree(len(pele_agora))
    for i, p in enumerate(pele_agora):
        kdp.insert(p, i)
    kdp.balance()
    centro_cab = Vector((0.0, pescoco.y, pescoco.z + 0.16))
    for v in cabelo_obj.data.vertices:
        p = cabelo_obj.matrix_world @ v.co
        perto_, _, dist = kdp.find(p)
        fora = (p - centro_cab).normalized()
        # fica pelo menos 7 mm acima da pele mais próxima
        falta = 0.007 - (p - perto_).dot(fora)
        if falta > 0:
            v.co = cabelo_obj.matrix_world.inverted() @ (p + fora * falta)

# ── 10. materiais simples, com nome ───────────────────────────────────────
def textura_de(o):
    for m in o.data.materials:
        if m and m.use_nodes:
            imgs = [n.image for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image]
            dif = [i for i in imgs if "diffuse" in i.name.lower()]
            if dif or imgs:
                return (dif or imgs)[0]
    return None


def material(nome, cor=(1, 1, 1, 1), imagem=None, alfa=False, rugosidade=0.7):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = cor
    b.inputs["Roughness"].default_value = rugosidade
    if imagem:
        tx = m.node_tree.nodes.new("ShaderNodeTexImage")
        tx.image = imagem
        m.node_tree.links.new(tx.outputs["Color"], b.inputs["Base Color"])
        if alfa:
            m.node_tree.links.new(tx.outputs["Alpha"], b.inputs["Alpha"])
            m.blend_method = "CLIP"
    return m


for o in [x for x in bpy.data.objects if x.type == "MESH"]:
    img = textura_de(o) if o not in (camisa, calcao, meiao, luva) else None
    if o is corpo:
        mat = material("pele", imagem=img, rugosidade=0.55)
    elif o in (camisa, calcao, meiao, luva):
        mat = material(o.name.split(".")[0], rugosidade=0.8)
    elif o is sobrancelha:
        mat = material("sobrancelha", imagem=img, alfa=True)
    elif o is cilios:
        mat = material("cilios", imagem=img, alfa=True)
    elif o is dentes:
        mat = material("dentes", imagem=img, rugosidade=0.3)
    elif o is olhos:
        mat = material("olhos", imagem=img, rugosidade=0.15)
    elif "shoe" in o.name.lower():
        mat = material("chuteira", cor=(0.05, 0.05, 0.05, 1), rugosidade=0.45)
    else:
        corte = next((c for c, ob in cabelos.items() if ob is o), "x")
        mat = material("cabelo_" + corte, imagem=img, alfa=True, rugosidade=0.85)
    o.data.materials.clear()
    o.data.materials.append(mat)
    o.name = mat.name

# ── 11. marcos pro shader (glTF: Y = altura, Z = frente) ──────────────────
cab = [p for p in (corpo.matrix_world @ v.co for v in corpo.data.vertices) if pescoco.z + 0.08 < p.z < pescoco.z + 0.25 and abs(p.x) < 0.02]
nariz = min(cab, key=lambda p: p.y) if cab else Vector((0, -0.1, pescoco.z + 0.17))
for k, val in {
    "nariz_y": nariz.z, "nariz_z": -nariz.y, "pescoco_y": pescoco.z, "ombro_x": abs(ombro.x), "ombro_y": ombro.z,
    "axila_y": AXILA, "barra_y": BARRA, "cos_y": COS, "gancho_y": gancho, "barra_calcao_y": BARRA_CALCAO,
    "punho_x": PUNHO, "meiao_topo_y": MEIAO_TOPO, "tronco_z": -tronco_y,
    "v_fundo": V_FUNDO, "v_incl": V_INCL, "frente_pescoco_z": -FRENTE_PESCOCO, "luva_x": LUVA_X if a.goleiro else 0.0,
}.items():
    rig[k] = round(val, 4)

rig["cabelo_padrao"] = CABELO
rig["cortes"] = ",".join(CORTES)
rig["controles_rosto"] = ",".join(ROSTO) if NOMES_ROSTO else ""
if NOMES_ROSTO:
    import json as _json
    # glTF: X = largura, Y = altura, Z = frente (Blender: x, z, −y)
    rig["cabelo_escalas"] = _json.dumps({k: [v[0], v[2], v[1]] for k, v in ESCALAS_CABELO.items()})
    rig["cranio_centro"] = _json.dumps([round(CENTRO_CRANIO.x, 4), round(CENTRO_CRANIO.z, 4), round(-CENTRO_CRANIO.y, 4)])
rig["pele_padrao"] = PELE

# Texturas com NOME ESTÁVEL e tamanho de celular, gravadas FORA do binário (pasta
# compartilhada): o cabelo short01 é o mesmo arquivo pra todo corpo, o navegador baixa
# uma vez só. Cabelo e sobrancelha precisam de alfa (PNG); pele, olhos e dentes vão
# em JPEG. Pele 1024 (close de rosto no celular), resto 512.
import tempfile
tmp = tempfile.mkdtemp(prefix="olefoot-atleta-")
for o in [x for x in bpy.data.objects if x.type == "MESH"]:
    if not o.data.materials:
        continue
    nome_mat = o.data.materials[0].name
    for n in o.data.materials[0].node_tree.nodes:
        if n.type != "TEX_IMAGE" or not n.image:
            continue
        img = n.image
        alfa = nome_mat.startswith(("cabelo", "sobrancelha", "cilios"))
        if nome_mat == "pele":
            arq, lado = "pele_" + PELE, 1024
        elif nome_mat.startswith("cabelo_"):
            arq, lado = nome_mat, 512
        else:
            arq, lado = nome_mat, 512
        if max(img.size) > lado:
            img.scale(lado, lado)
        destino = os.path.join(tmp, arq + (".png" if alfa else ".jpg"))
        cena_r = bpy.context.scene.render.image_settings
        cena_r.file_format = "PNG" if alfa else "JPEG"
        cena_r.color_mode = "RGBA" if alfa else "RGB"
        if not alfa:
            cena_r.quality = 86
        img.save_render(destino)
        novo_img = bpy.data.images.load(destino)
        novo_img.name = arq
        n.image = novo_img

# Toda malha com a transformação APLICADA (vértice = posição no mundo, em metros): o
# shader do uniforme pinta pela posição de repouso; a malha musculosa e a chuteira
# vinham com escala/rotação no objeto e o jogo recebia outro referencial.
for o in [x for x in bpy.data.objects if x.type == "MESH"]:
    rel = rig.matrix_world.inverted() @ o.matrix_world
    if any(abs(rel[i][j] - (1.0 if i == j else 0.0)) > 1e-6 for i in range(4) for j in range(4)):
        print("ATLETA aplicando transformação em", o.name)
        o.data.transform(rel)
        if o.data.shape_keys:
            for kb in o.data.shape_keys.key_blocks:
                for d in kb.data:
                    d.co = rel @ d.co
        o.matrix_world = rig.matrix_world.copy()

# ── 11a. CHUTEIRA DE JOGO ─────────────────────────────────────────────────
# O calçado do pacote é um tênis de cano alto e bico gordo. Chuteira é baixa, justa e afilada, e
# tem trava: aqui o cano é cortado abaixo do tornozelo, o bico desce e afina, e a sola ganha travas.
def chuteira_de_jogo(sap):
    bm_ = bmesh.new()
    bm_.from_mesh(sap.data)
    dl = bm_.verts.layers.deform.verify()
    bmesh.ops.delete(bm_, geom=[f_ for f_ in bm_.faces if all(v.co.z > Z_CANO for v in f_.verts)], context="FACES")
    bmesh.ops.delete(bm_, geom=[v for v in bm_.verts if not v.link_faces], context="VERTS")
    for v in bm_.verts:            # boca lisa: o que sobrou acima da linha desce pra ela (sem dentes)
        if v.co.z > Z_CANO:
            v.co.z = Z_CANO
    for s_ in (1, -1):
        vs = [v for v in bm_.verts if v.co.x * s_ > 0]
        if not vs:
            continue
        y0, y1 = min(v.co.y for v in vs), max(v.co.y for v in vs)     # y0 = bico (frente = −Y)
        zs = min(v.co.z for v in vs)
        comp = y1 - y0
        def faixa(t, dt=0.06):
            xs = [v.co.x for v in vs if abs((v.co.y - y0) / comp - t) < dt and v.co.z < zs + 0.03]
            return (min(xs), max(xs)) if xs else (None, None)
        meio = {}
        for k in range(21):
            a_, b_ = faixa(k / 20)
            meio[k] = ((a_ + b_) / 2, (b_ - a_) / 2) if a_ is not None else None
        def eixo(t):
            k = min(20, max(0, int(round(t * 20))))
            while meio[k] is None and k < 20:
                k += 1
            return meio[k] or (sum(v.co.x for v in vs) / len(vs), 0.04)
        Z_SOLA = zs + 0.014
        for v in vs:
            t = (v.co.y - y0) / comp                       # 0 bico → 1 calcanhar
            cx_, _ = eixo(t)
            bico = 1.0 - suave(t, 0.0, 0.5)
            if v.co.z > Z_SOLA:                            # cabedal baixo no bico, justo no meio do pé
                v.co.z = Z_SOLA + (v.co.z - Z_SOLA) * (1.0 - 0.26 * bico)
            v.co.x = cx_ + (v.co.x - cx_) * (1.0 - 0.10 * bico - 0.05 * (1.0 - abs(2 * t - 1)))
            # boca justa no tornozelo
            boca = suave(v.co.z, Z_CANO - 0.03, Z_CANO)
            if boca > 0 and t > 0.45:
                cy_ = y0 + comp * 0.80
                v.co.x = cx_ + (v.co.x - cx_) * (1.0 - 0.10 * boca)
                v.co.y = cy_ + (v.co.y - cy_) * (1.0 - 0.07 * boca)
        velhos = list(vs)
        # travas: 4 no calcanhar, 6 na frente (somem na grama com o pé plantado; aparecem na corrida e no chute)
        for t, lado in ((0.14, -0.55), (0.14, 0.55), (0.30, -0.68), (0.30, 0.68), (0.47, -0.62), (0.47, 0.62),
                        (0.80, -0.55), (0.80, 0.55), (0.93, -0.42), (0.93, 0.42)):
            cx_, meia = eixo(t)
            c = Vector((cx_ + lado * meia * 0.9, y0 + comp * t, zs - 0.004))
            r = bmesh.ops.create_cone(bm_, cap_ends=True, cap_tris=True, segments=8, radius1=0.0048, radius2=0.0075, depth=0.012,
                                      matrix=Matrix.Translation(c))
            perto_ = min(velhos, key=lambda u: (u.co - c).length_squared)
            for v in r["verts"]:
                for g_, w_ in perto_[dl].items():
                    v[dl][g_] = w_
    bm_.normal_update()
    bm_.to_mesh(sap.data)
    bm_.free()
    for pol in sap.data.polygons:
        pol.use_smooth = True


_sap = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("chuteira")), None)
if _sap:
    chuteira_de_jogo(_sap)

# ── 11b. SOMBRA DE CONTATO gravada na malha (cor por vértice) ─────────────
# O que separa "boneco" de "jogador" nas referências é a sombra onde a luz não entra: embaixo da
# manga, da barra do calção e da camisa, no pescoço, na órbita do olho, entre os dedos, na dobra
# do músculo. Aqui cada vértice solta raios pro lado de fora e guarda quanto céu enxerga.
from mathutils.bvhtree import BVHTree


EIXO_GLTF = False   # nesta etapa as malhas ainda estão no referencial do Blender (Z = altura)


def definicao_muscular(o, nrm, alcance_mm=3.5, forca=0.30):
    """
    DEFINIÇÃO MUSCULAR pintada na pele: o sulco entre dois músculos (quadríceps, panturrilha, joelho,
    bíceps/tríceps, antebraço) escurece. A malha tem o relevo, mas a luz do jogo é larga e a perna
    saía lisa como boneco; nas referências a perna de jogador tem desenho. Mede quanto cada ponto
    está ABAIXO da superfície alisada (vale) e devolve o quanto escurecer (0–forca). Rosto e mão ficam de fora.
    """
    me = o.data
    viz = [[] for _ in me.vertices]
    for e in me.edges:
        i, j = e.vertices
        viz[i].append(j); viz[j].append(i)
    P = [v.co.copy() for v in me.vertices]
    S = P
    for _ in range(6):
        S = [(sum((S[j] for j in viz[i]), Vector((0, 0, 0))) / len(viz[i])) * 0.5 + S[i] * 0.5 if viz[i] else S[i] for i in range(len(P))]
    mw_ = o.matrix_world
    out = []
    for i, p in enumerate(P):
        n = nrm[i]
        w = mw_ @ p
        if n.length < 1e-12 or w.z > pescoco.z - 0.01 or abs(w.x) > mao.x - 0.02:
            out.append(0.0)
            continue
        fundo = (S[i] - p).dot(n.normalized()) * 1000.0      # mm abaixo da superfície alisada
        out.append(forca * max(0.0, min(1.0, fundo / alcance_mm)))
    for _ in range(2):   # sem pontilhado: o sulco é uma linha macia
        out = [(sum(out[j] for j in viz[i]) / len(viz[i])) * 0.5 + out[i] * 0.5 if viz[i] else out[i] for i in range(len(out))]
    return out


def assar_oclusao(alvos, tapam, raios=24, alcance=0.11, forca=0.85):
    vs, ts = [], []
    for o in tapam:
        o.data.calc_loop_triangles()
        base = len(vs)
        vs += [o.matrix_world @ v.co for v in o.data.vertices]
        ts += [tuple(base + i for i in t.vertices) for t in o.data.loop_triangles]
    arv = BVHTree.FromPolygons(vs, ts)
    dirs = []
    for k in range(raios):  # hemisfério, mais raios perto da normal
        u, ang = (k + 0.5) / raios, k * 2.399963
        r_ = math.sqrt(u)
        dirs.append((r_ * math.cos(ang), r_ * math.sin(ang), math.sqrt(1 - u)))
    for o in alvos:
        o.data.calc_loop_triangles()
        nrm = [Vector((0, 0, 0)) for _ in o.data.vertices]   # normal por área (independe de shape key)
        for t in o.data.loop_triangles:
            for i in t.vertices:
                nrm[i] += t.normal * t.area
        cor = o.data.color_attributes.get("Col") or o.data.color_attributes.new("Col", "BYTE_COLOR", "POINT")
        rot = o.matrix_world.to_3x3()
        vale = definicao_muscular(o, nrm) if o.name == "pele" else None
        for v in o.data.vertices:
            n = (rot @ nrm[v.index])
            if n.length < 1e-12:
                cor.data[v.index].color = (1, 1, 1, 1)
                continue
            n.normalize()
            t1 = n.orthogonal().normalized()
            t2 = n.cross(t1)
            p = o.matrix_world @ v.co + n * 0.003
            tapado = 0.0
            for dx, dy, dz in dirs:
                d = t1 * dx + t2 * dy + n * dz
                hit = arv.ray_cast(p, d, alcance)
                if hit[0] is not None:
                    tapado += 1.0 - hit[3] / alcance
            luz = 1.0 - forca * min(1.0, tapado / raios * 1.6)
            # as duas pernas do calção ficam a um dedo uma da outra: sem piso, o lado de dentro saía
            # quase preto e, com a perna aberta, lia como buraco
            # a pele dentro do decote em V fica à mostra quando a gola é V: o pano da gola redonda
            # (que só existe pra ser recortado no shader) não pode escurecê-la
            if o.name == "pele" and no_decote_v(Vector((p.x, -p.z, p.y)) if EIXO_GLTF else p, 0.03):
                luz = max(luz, 0.82)
            if o.name == "calcao":
                luz = max(luz, 0.72 if n.x * p.x < 0 and p.z < gancho else 0.5)
            if o.name == "pele" and vale is not None:
                luz *= 1.0 - vale[v.index]
            cor.data[v.index].color = (luz, luz, luz, 1.0)
        o.data.color_attributes.active_color = cor
        o.data.color_attributes.render_color_index = list(o.data.color_attributes).index(cor)


_malhas = {o.name: o for o in bpy.data.objects if o.type == "MESH"}
_tapam = [o for n, o in _malhas.items() if n in ("pele", "camisa", "calcao", "meiao", "luva", "chuteira")]
assar_oclusao(_tapam, _tapam)
# o resto sai branco (cabelo, olhos, dentes, sobrancelha): o material não escurece
for n, o in _malhas.items():
    if o not in _tapam:
        cor = o.data.color_attributes.new("Col", "BYTE_COLOR", "POINT")
        for d in cor.data:
            d.color = (1, 1, 1, 1)
        o.data.color_attributes.active_color = cor

# ── 12. GLB ───────────────────────────────────────────────────────────────
for o in bpy.data.objects:
    o.select_set(True)
os.makedirs(os.path.dirname(os.path.abspath(os.path.expanduser(a.saida))), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.expanduser(a.saida), export_format="GLTF_SEPARATE" if a.saida.endswith(".gltf") else "GLB",
    export_texture_dir=a.texturas, use_selection=False,
    export_animations=False, export_skins=True, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True, export_yup=True,
    export_extras=True, export_image_format="AUTO", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
)
print("ATLETA OK", a.saida, {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"},
      "total", sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"))
