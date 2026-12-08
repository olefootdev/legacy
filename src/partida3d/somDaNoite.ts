/**
 * NOITE DE FINAL — o som da cerimônia, todo sintetizado (Web Audio, nenhum arquivo, nada de terceiros):
 *  - a torcida: chiado filtrado com respiração lenta (cântico), que sobe no rugido da entrada dos times;
 *  - fogos: estalo + estrondo grave;
 *  - O HINO OLEFOOT (5 s, melodia original): metais em acordes (Dó · Sol · Lá menor · Fá · Dó), a melodia por
 *    cima, tímpano no tempo e a torcida cantando junto (vogal "ô" no ruído);
 *  - o apito do pontapé inicial.
 * Só começa depois de um clique (regra do navegador).
 */
export interface SomDaNoite {
  torcida(nivel: number): void;
  fogos(): void;
  hino(): void;
  apito(): void;
  parar(): void;
}

export function criarSomDaNoite(): SomDaNoite | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  void ctx.resume();
  const mestre = ctx.createGain();
  mestre.gain.value = 0.8;
  // um "salão" barato: eco curto realimentado (soa como estádio aberto)
  const eco = ctx.createDelay(1);
  eco.delayTime.value = 0.19;
  const volta = ctx.createGain();
  volta.gain.value = 0.32;
  const filtroEco = ctx.createBiquadFilter();
  filtroEco.type = 'lowpass'; filtroEco.frequency.value = 2200;
  eco.connect(filtroEco).connect(volta).connect(eco);
  volta.connect(mestre);
  mestre.connect(ctx.destination);
  const entrada = ctx.createGain();
  entrada.connect(mestre);
  entrada.connect(eco);

  // ── ruído (2 s em laço) ──
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ruido = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; };

  // ── torcida ──
  const t0 = ruido();
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  const gT = ctx.createGain(); gT.gain.value = 0;
  // cântico: o volume respira a ~0,45 Hz
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.45;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.05;
  lfo.connect(lfoG).connect(gT.gain);
  t0.connect(bp).connect(lp).connect(gT).connect(mestre);
  t0.start(); lfo.start();

  const agora = () => ctx.currentTime;
  const nota = (f: number, ini: number, dur: number, vol: number, tipo: OscillatorType = 'sawtooth', corte = 1800) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ini);
    g.gain.linearRampToValueAtTime(vol, ini + 0.06);
    g.gain.setValueAtTime(vol, ini + dur - 0.12);
    g.gain.linearRampToValueAtTime(0, ini + dur);
    const f1 = ctx.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.value = corte;
    g.connect(f1).connect(entrada);
    for (const det of [-6, 0, 7]) {
      const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = f; o.detune.value = det;
      o.connect(g); o.start(ini); o.stop(ini + dur + 0.05);
    }
  };
  const tambor = (ini: number, vol = 0.5) => {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(95, ini); o.frequency.exponentialRampToValueAtTime(48, ini + 0.35);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, ini); g.gain.exponentialRampToValueAtTime(0.001, ini + 0.6);
    o.connect(g).connect(entrada); o.start(ini); o.stop(ini + 0.65);
  };
  const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

  return {
    torcida(nivel) { gT.gain.setTargetAtTime(0.06 + 0.32 * Math.max(0, Math.min(1, nivel)), agora(), 0.6); },
    fogos() {
      const t = agora() + Math.random() * 0.2;
      const s = ruido(); const f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(6000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      s.connect(f).connect(g).connect(entrada); s.start(t); s.stop(t + 0.75);
      tambor(t, 0.6);
    },
    hino() {
      const t = agora() + 0.05, b = 0.62;            // 8 tempos de 0,62 s ≈ 5 s
      // acordes (MIDI): C · G · Am · F · C
      const acordes: [number, number][] = [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2]];
      const notas: Record<number, number[]> = { 0: [48, 55, 60, 64], 2: [43, 55, 59, 62], 3: [45, 57, 60, 64], 4: [41, 53, 57, 60], 6: [48, 55, 60, 64] };
      for (const [ini, dur] of acordes) for (const m of notas[ini]!) nota(hz(m), t + ini * b, dur * b, 0.035, 'sawtooth', 1500);
      // a melodia (original): sol-dó-mi-ré · dó-si-dó-ré · mi-sol-mi-dó
      const mel: [number, number, number][] = [[67, 0, 0.5], [72, 0.5, 0.5], [76, 1, 1], [74, 2, 0.5], [72, 2.5, 0.5], [71, 3, 1], [72, 4, 0.5], [74, 4.5, 0.5], [76, 5, 0.5], [79, 5.5, 0.5], [76, 6, 0.5], [72, 6.5, 1.5]];
      for (const [m, ini, dur] of mel) nota(hz(m), t + ini * b, dur * b, 0.05, 'triangle', 3200);
      for (let k = 0; k < 8; k++) tambor(t + k * b, k % 4 === 0 ? 0.55 : 0.3);
      // a torcida cantando junto: ruído com formantes de "ô" (500 e 850 Hz)
      const s = ruido();
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 500; f1.Q.value = 6;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 850; f2.Q.value = 6;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.6); g.gain.setValueAtTime(0.5, t + 8 * b - 0.4); g.gain.linearRampToValueAtTime(0, t + 8 * b + 0.3);
      s.connect(f1).connect(g); s.connect(f2).connect(g); g.connect(entrada);
      s.start(t); s.stop(t + 8 * b + 0.4);
    },
    apito() {
      const t = agora();
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2950;
      const v = ctx.createOscillator(); v.frequency.value = 28;
      const vg = ctx.createGain(); vg.gain.value = 90;
      v.connect(vg).connect(o.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.03); g.gain.setValueAtTime(0.18, t + 0.85); g.gain.linearRampToValueAtTime(0, t + 0.95);
      o.connect(g).connect(entrada); o.start(t); v.start(t); o.stop(t + 1); v.stop(t + 1);
    },
    parar() { void ctx.close(); },
  };
}
