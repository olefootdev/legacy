/**
 * `?seguir=home-2` na /dev/partida-inteira (só DEV): a câmera 3D acompanha um atleta de perto, durante o jogo.
 * 1 rosto · 2 corpo inteiro · 3 joelho · 4 chuteira · 5 braço (ou `&foco=corpo`)
 * ← → giram em volta dele · ↑ ↓ aproximam e afastam · C solta a câmera (volta a transmissão) e prende de novo.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export function seguirAtleta(): () => void {
  const id = new URLSearchParams(window.location.search).get('seguir');
  if (!id) return () => {};
  // foco: osso, distância, altura da câmera e quanto o olhar desce
  const FOCOS: Record<string, [RegExp, number, number, number]> = { rosto: [/Head$/, 2.6, 0.08, -1], corpo: [/Hips$/, 4.6, 0.25, 0.02], joelho: [/LeftLeg$/, 1.5, 0.15, 0.05], chuteira: [/LeftFoot$/, 1.2, 0.3, 0], braco: [/LeftForeArm$/, 1.4, 0.1, 0] };
  const nomes = Object.keys(FOCOS), f0 = new URLSearchParams(window.location.search).get('foco') ?? 'rosto';
  const k = { ang: 0.45, d: (FOCOS[f0] ?? FOCOS.rosto!)[1], preso: true, foco: FOCOS[f0] ?? FOCOS.rosto! };
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') k.ang -= 0.2; else if (e.key === 'ArrowRight') k.ang += 0.2;
    else if (e.key === 'ArrowUp') k.d = Math.max(0.7, k.d * 0.85); else if (e.key === 'ArrowDown') k.d = Math.min(14, k.d / 0.85);
    else if (/^[1-5]$/.test(e.key)) { k.foco = FOCOS[nomes[Number(e.key) - 1]!]!; k.d = k.foco[1]; }
    else if (e.key === 'c' || e.key === 'C') k.preso = !k.preso; else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', tecla);
  const iv = window.setInterval(() => {
    const p = (window as any).__palco3d, palco = p?.palco, mix = palco?.mixamo;
    if (!mix || palco.__seguindo) return;
    palco.__seguindo = true;
    const T = p.THREE, cam = p.camera, v = new T.Vector3(), f = new T.Vector3(), q4 = new T.Quaternion();
    let giro: number | null = null;
    const atualizar = mix.atualizar.bind(mix), render = palco.acabamento.render.bind(palco.acabamento);
    // ele entra como o "destacado": sempre com o corpo completo
    mix.atualizar = (q: any, dt: number, foco: any) => {
      const j = k.preso ? q.jogadores.find((x: any) => x.f.id === id) : null;
      return atualizar(q, dt, j ? { id, x: j.x - 52.5, z: j.z - 34 } : foco);
    };
    palco.acabamento.render = (dt: number, medir?: boolean) => {
      const c = k.preso ? mix.corpos.find((x: any) => x.dono === id) : null;
      let osso: any = null;
      c?.boneco.traverse((o: any) => { if (o.isBone && k.foco[0].test(o.name)) osso = o; });
      if (osso) {
        osso.getWorldPosition(v);
        f.set(0, 0, 1).applyQuaternion(c.raiz.getWorldQuaternion(q4));
        const alvo = Math.atan2(f.x, f.z), dif = giro === null ? 0 : Math.atan2(Math.sin(alvo - giro), Math.cos(alvo - giro));
        giro = giro === null ? alvo : giro + dif * Math.min(1, dt * 3);
        const a = giro + k.ang, baixa = k.foco[3] < 0 ? Math.min(0.75, Math.max(0, (k.d - 1.4) * 0.28)) : k.foco[3];
        cam.position.set(v.x + Math.sin(a) * k.d, Math.max(0.12, v.y + k.foco[2]), v.z + Math.cos(a) * k.d);
        cam.lookAt(v.x, v.y - baixa, v.z); cam.fov = 30; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      } else giro = null;
      return render(dt, medir);
    };
  }, 300);
  return () => { window.clearInterval(iv); window.removeEventListener('keydown', tecla); };
}
