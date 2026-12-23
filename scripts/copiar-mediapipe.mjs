// Create Your Player: o detector de rosto (MediaPipe, Apache-2.0) roda NO APARELHO — o wasm vem do pacote npm
// e o site serve de /mp/wasm (o modelo face_landmarker.task fica em public/mp, no git). Roda antes do dev e do build.
import fs from 'node:fs';
const DE = 'node_modules/@mediapipe/tasks-vision/wasm', PARA = 'public/mp/wasm';
fs.mkdirSync(PARA, { recursive: true });
for (const f of fs.readdirSync(DE)) fs.copyFileSync(`${DE}/${f}`, `${PARA}/${f}`);
