# motion-lab — OLEFOOT MOTION LAB

Fábrica de animação própria: vídeo → pose → 3D → Master Rig → limpeza → biblioteca → Unreal.
Decisões, licenças e resultados: [`docs/MOTION-LAB.md`](../docs/MOTION-LAB.md).

```
olefoot_motion/   etapas 1–11 (Python, roda no processador)
blender/          retarget_mestre.py — Master Rig v1, retarget, FBX root motion + in place, .blend, render
unreal/           importar_validar.py — Unreal 5.8 sem janela: import, Root Motion, Sync Marker, conferência
testes/           autoteste sem vídeo
```

## Preparar (uma vez)

```
py -3.12 -m venv C:/projetors-dev/motion-lab-dados/.venv
C:/projetors-dev/motion-lab-dados/.venv/Scripts/python -m pip install -r motion-lab/requirements.txt
```
Modelos em `C:/projetors-dev/motion-lab-dados/modelos/`:
`pose_landmarker_heavy.task` (storage.googleapis.com/mediapipe-models, Apache-2.0) e `yolox_m.onnx`
(github.com/Megvii-BaseDetection/YOLOX releases 0.1.1rc0, Apache-2.0). O RTMPose o `rtmlib` baixa sozinho.

Variáveis: `MOTION_LAB_DADOS`, `OLEFOOT_EPIC`, `BLENDER`, `UNREAL_CMD`, `UNREAL_PROJETO` (padrões nesta máquina em `comum.py`).

Nada aqui vai para o site. Movimento de transmissão de TV fica `producao: false` até ser recapturado com vídeo autorizado.
