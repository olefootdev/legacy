"""ETAPA 8 + 11 — OLEFOOT MOTION LIBRARY (versionada, pesquisável) e aprendizado contínuo.

BIBLIOTECA/
  indice.json                         uma linha por movimento: versão viva + resumo pesquisável
  movimentos/<id>/v001/               FBX root motion, FBX in place, .blend (Actions), meta.json, pose.npz, previa.mp4
Fora do git (repositório público): a biblioteca mora em DADOS.

Aprendizado contínuo (etapa 11): cada captura nova é comparada com a biblioteca pela "assinatura" do gesto
(pose relativa ao quadril, 32 amostras alinhadas no contato, canhoto espelhado para destro):
  distância < DUPLICADO  → é o mesmo gesto: vira versão nova só se a qualidade for maior (senão é descartada);
  distância > INEDITO    → movimento inédito (entra marcado para revisão humana);
  entre os dois          → variação de um existente (entra ligada a ele).
Nada vira "producao" sozinho: a promoção exige validação (campo `validado_por`) e licença de produção.

Uso:
  python -m olefoot_motion.biblioteca buscar --categoria passe --pe D --qualidade 0.7
  python -m olefoot_motion.biblioteca listar
"""
from __future__ import annotations

import argparse
import shutil
import time
from pathlib import Path

import numpy as np

from .comum import BIBLIOTECA, gravar_json, ler_json

DUPLICADO, INEDITO = 0.045, 0.16  # metros (erro médio por junta na assinatura)
INDICE = BIBLIOTECA / "indice.json"
# espelho esquerda ↔ direita (MediaPipe 33)
ESPELHO = [0, 4, 5, 6, 1, 2, 3, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17, 20, 19, 22, 21, 24, 23, 26, 25, 28, 27, 30, 29, 32, 31]


def assinatura(M: np.ndarray, contato: int, pe_que_bate: str, n: int = 32) -> np.ndarray:
    """Pose relativa ao quadril, de frente padronizada, reamostrada em n quadros com o contato no meio."""
    quad = M[:, [23, 24]].mean(1, keepdims=True)
    R = M - quad
    dir_ = (R[contato, 24] - R[contato, 23])[[0, 2]]
    ang = np.arctan2(dir_[1], dir_[0])
    c, s = np.cos(-ang), np.sin(-ang)
    x, z = R[..., 0] * c - R[..., 2] * s, R[..., 0] * s + R[..., 2] * c
    R = np.stack([x, R[..., 1], z], -1)
    if pe_que_bate == "E":
        R = R[:, ESPELHO] * np.array([-1, 1, 1])
    antes = np.linspace(0, contato, n // 2, endpoint=False)
    depois = np.linspace(contato, len(M) - 1, n - n // 2)
    t = np.r_[antes, depois]
    i0 = np.floor(t).astype(int)
    i1 = np.minimum(i0 + 1, len(M) - 1)
    w = (t - i0)[:, None, None]
    return (1 - w) * R[i0] + w * R[i1]


def distancia(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.linalg.norm(a - b, axis=-1).mean())


def carregar_indice() -> dict:
    return ler_json(INDICE) if INDICE.exists() else {"versao_esquema": 1, "movimentos": {}}


def _mesma_origem(meta: dict, idx: dict) -> str | None:
    o = meta.get("origem", {})
    for mid, linha in idx["movimentos"].items():
        arq = BIBLIOTECA / "movimentos" / mid / linha["versao_viva"] / "meta.json"
        if arq.exists():
            ov = ler_json(arq).get("origem", {})
            if ov.get("jogo") == o.get("jogo") and ov.get("quadros_video") == o.get("quadros_video") and o.get("jogo"):
                return mid
    return None


def registrar(meta: dict, arquivos: dict[str, Path], assin: np.ndarray, pose: dict[str, np.ndarray]) -> dict:
    """Entra na biblioteca respeitando a deduplicação. Devolve a decisão."""
    idx = carregar_indice()
    cat = meta["categoria"]
    vizinhos = []
    for mid, linha in idx["movimentos"].items():
        if linha["categoria"] != cat:
            continue
        pasta = BIBLIOTECA / "movimentos" / mid / linha["versao_viva"]
        if (pasta / "pose.npz").exists():
            vizinhos.append((distancia(assin, np.load(pasta / "pose.npz")["assinatura"]), mid, linha))
    vizinhos.sort(key=lambda x: x[0])
    decisao = {"vizinho_mais_perto": None if not vizinhos else {"id": vizinhos[0][1], "distancia_m": round(vizinhos[0][0], 4)}}
    mesma = _mesma_origem(meta, idx)
    if mesma:
        # a MESMA captura refeita com o pipeline melhorado: versão nova do mesmo movimento (a anterior fica guardada)
        meta["id"] = mesma
        meta["reprocessado"] = {"de": idx["movimentos"][mesma]["versao_viva"], "motivo": meta.get("motivo_versao", "pipeline melhorado")}
        decisao["acao"] = "reprocessado"
    elif vizinhos and vizinhos[0][0] < DUPLICADO:
        d, mid, linha = vizinhos[0]
        if meta["qualidade"]["nota"] <= linha["qualidade"]:
            decisao.update(acao="descartado_duplicado", id=mid)
            return decisao
        meta["id"] = mid
        decisao["acao"] = "nova_versao_melhor"
    elif not vizinhos or vizinhos[0][0] > INEDITO:
        decisao["acao"] = "inedito"
        meta["revisao"] = "pendente: movimento inédito, conferir antes de usar"
    else:
        decisao["acao"] = "variacao"
        meta["variacao_de"] = vizinhos[0][1]
    mid = meta["id"]
    versoes = sorted((BIBLIOTECA / "movimentos" / mid).glob("v*")) if (BIBLIOTECA / "movimentos" / mid).exists() else []
    v = f"v{len(versoes) + 1:03d}"
    pasta = BIBLIOTECA / "movimentos" / mid / v
    pasta.mkdir(parents=True, exist_ok=True)
    meta["versao"] = v
    meta["registrado_em"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    for nome, origem in arquivos.items():
        if origem and Path(origem).exists():
            shutil.copy2(origem, pasta / nome)
    np.savez_compressed(pasta / "pose.npz", assinatura=assin, **pose)
    gravar_json(pasta / "meta.json", meta)
    anterior = idx["movimentos"].get(mid) or {}
    idx["movimentos"][mid] = {"versao_viva": v, "categoria": cat, "subtipo": meta.get("subtipo"), "pe": meta["pe_dominante"],
                              "duracao_s": meta["duracao_s"], "qualidade": meta["qualidade"]["nota"],
                              "producao": meta["licenciamento"]["producao"], "origem": meta["origem"]["tipo"],
                              "dificuldade": meta["dificuldade_tecnica"], "velocidade_m_s": meta["velocidade"]["aproximacao_m_s"]}
    # a aprovação do fundador vale para a versão que ele viu: versão nova nasce sem aprovação e guarda a anterior
    ap = anterior.get("aprovacao") or anterior.get("aprovacao_anterior")
    if ap:
        idx["movimentos"][mid]["aprovacao_anterior"] = ap
    gravar_json(INDICE, idx)
    decisao.update(id=mid, versao=v, pasta=str(pasta))
    return decisao


def buscar(categoria=None, pe=None, qualidade=0.0, producao=None, dur_max=None) -> list[tuple[str, dict]]:
    out = []
    for mid, l in carregar_indice()["movimentos"].items():
        if categoria and l["categoria"] != categoria:
            continue
        if pe and l["pe"] != pe:
            continue
        if l["qualidade"] < qualidade:
            continue
        if producao is not None and l["producao"] != producao:
            continue
        if dur_max and l["duracao_s"] > dur_max:
            continue
        out.append((mid, l))
    return sorted(out, key=lambda x: -x[1]["qualidade"])


def promover(mid: str, validado_por: str, licenca: str) -> None:
    """Único caminho para um movimento ir à produção: alguém valida e a licença da fonte permite."""
    idx = carregar_indice()
    l = idx["movimentos"][mid]
    pasta = BIBLIOTECA / "movimentos" / mid / l["versao_viva"]
    meta = ler_json(pasta / "meta.json")
    if meta["origem"]["tipo"] == "transmissao_tv":
        raise SystemExit("recusado: fonte é transmissão de TV — recapture com vídeo autorizado (o gesto serve de referência)")
    meta["licenciamento"].update(producao=True, validado_por=validado_por, licenca=licenca)
    gravar_json(pasta / "meta.json", meta)
    l["producao"] = True
    gravar_json(INDICE, idx)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    b = sp.add_parser("buscar")
    b.add_argument("--categoria")
    b.add_argument("--pe")
    b.add_argument("--qualidade", type=float, default=0)
    b.add_argument("--producao", choices=["sim", "nao"])
    b.add_argument("--dur-max", type=float)
    sp.add_parser("listar")
    p = sp.add_parser("promover")
    p.add_argument("id")
    p.add_argument("--validado-por", required=True)
    p.add_argument("--licenca", required=True)
    a = ap.parse_args()
    if a.cmd == "promover":
        promover(a.id, a.validado_por, a.licenca)
    else:
        prod = None if a.cmd == "listar" or not a.producao else a.producao == "sim"
        r = buscar() if a.cmd == "listar" else buscar(a.categoria, a.pe, a.qualidade, prod, a.dur_max)
        for mid, l in r:
            print(f"{mid:40s} {l['versao_viva']} {l['categoria']}/{l['subtipo']} pé {l['pe']} {l['duracao_s']}s q={l['qualidade']} "
                  f"dif={l['dificuldade']} prod={'sim' if l['producao'] else 'não'} ({l['origem']})")
        print(f"{len(r)} movimento(s)")
