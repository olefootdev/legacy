/**
 * BATERIA DO AMBIENTE (12/12) — o corpo e a bola contra o que está parado no palco: traves, redes, placas e o chão.
 * Roda junto da bateria do corpo (AMBIENTE=1, ligado por `npm run bateria:corpo`). Medidas do palco3d/estadio3d/bola3d:
 * trave a x = ±52,5 e z = ±3,66 (raio 7 cm, travessão a 2,44 m), rede com 2 m de fundo no chão e 1 m no alto,
 * placas a 4,2 m das linhas (95 cm de altura), com a abertura atrás de cada gol (z entre −8 e 8).
 *
 *   jogador na trave        osso do corpo a menos de (raio do osso + 7 cm − 2 cm) do poste ou do travessão
 *   jogador pela rede       um ponto do corpo cruza o pano lateral ou o fundo da rede de um quadro para o outro
 *   jogador na placa        ponto do corpo dentro da caixa da placa · jogador além das placas (fora do palco)
 *   bola pela rede          a bola cruza a lateral ou o fundo da rede (entra ou sai por onde não tem boca)
 *   bola na trave           centro da bola a menos de 15 cm do eixo do poste (meia bola dentro do ferro)
 *   bola no chão            centro da bola mais de 3 cm abaixo do raio (afundada no gramado)
 *   bola na placa           centro da bola dentro da caixa da placa
 */
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
type CorpoA = { dono: string | null; raiz: THREE.Object3D; boneco: THREE.Object3D; golpeNome?: string | null };
type Conta = { quadros: number; episodios: number; pior: number; porClipe: Record<string, number>; exemplos: { partida: number; t: number; id: string; clipe: string; valor: number }[] };
const MX = 52.5, MZ = 3.66, ALT = 2.44, R_TRAVE = 0.07, FUNDO_BAIXO = 2.0, FUNDO_ALTO = 1.0, PLACA_Z = 34 + 4.2, PLACA_X = 52.5 + 4.2, PLACA_ALT = 0.95, MEIA_PLACA = 0.075;
const PONTOS: [string, number][] = [['Hips', 0.10], ['Spine2', 0.11], ['Head', 0.09], ['LeftLeg', 0.05], ['RightLeg', 0.05], ['LeftFoot', 0.045], ['RightFoot', 0.045], ['LeftHand', 0.035], ['RightHand', 0.035], ['LeftForeArm', 0.035], ['RightForeArm', 0.035]];
const fundoEm = (y: number) => FUNDO_BAIXO + (FUNDO_ALTO - FUNDO_BAIXO) * Math.min(1, Math.max(0, y / ALT));
/** Cruzou o pano da rede entre `a` e `b`? (lateral: z = ±MZ com x dentro do fundo; fundo: x = MX + fundo com |z| < MZ) */
function cruzouRede(ax: number, ay: number, az: number, bx: number, by: number, bz: number): 'lateral' | 'fundo' | 'teto' | null {
  const da = Math.abs(ax) - MX, db = Math.abs(bx) - MX;   // quanto para trás da linha do gol
  if (Math.sign(ax) !== Math.sign(bx) || Math.max(ay, by) > ALT + 0.6) return null;
  for (const s of [-1, 1]) if ((az - s * MZ) * (bz - s * MZ) < 0) { const u = (s * MZ - az) / (bz - az), d = da + (db - da) * u, y = ay + (by - ay) * u; if (d > 0.12 && d < fundoEm(y) && y < ALT) return 'lateral'; }
  const fa = da - fundoEm(ay), fb = db - fundoEm(by);
  if (fa * fb < 0) { const u = fa / (fa - fb), z = az + (bz - az) * u, y = ay + (by - ay) * u; if (Math.abs(z) < MZ && y < ALT) return 'fundo'; }
  if ((ay - ALT) * (by - ALT) < 0) { const u = (ALT - ay) / (by - ay), d = da + (db - da) * u, z = az + (bz - az) * u; if (d > 0.12 && d < FUNDO_ALTO && Math.abs(z) < MZ) return 'teto'; }
  return null;
}
const naPlaca = (x: number, y: number, z: number, r: number): number => {
  if (y - r > PLACA_ALT) return 0;
  const lz = MEIA_PLACA + r - Math.abs(Math.abs(z) - PLACA_Z), lx = MEIA_PLACA + r - Math.abs(Math.abs(x) - PLACA_X);
  if (lz > 0.02 && Math.abs(x) < 55.5 && !(z < 0 && Math.abs(x) < 1.75)) return lz;
  if (lx > 0.02 && Math.abs(z) > 8 && Math.abs(z) < 32) return lx;
  return 0;
};

export function criarAmbiente() {
  const contas: Record<string, Conta> = {};
  const ossos = new WeakMap<CorpoA, Record<string, THREE.Object3D>>();
  const antes = new Map<string, { quadro: number; p: Float32Array }>();
  const aberto = new Map<string, number>();
  const V = new THREE.Vector3();
  let quadro = 0, corposQuadro = 0, partidas = 0, partidaAtual = -1, bolaAntes: { x: number; y: number; z: number; quadro: number } | null = null, quadrosDeBola = 0;
  const marcar = (nome: string, valor: number, partida: number, t: number, id: string, clipe: string) => {
    const k = (contas[nome] ??= { quadros: 0, episodios: 0, pior: 0, porClipe: {}, exemplos: [] });
    k.quadros++; k.porClipe[clipe] = (k.porClipe[clipe] ?? 0) + 1; if (valor > k.pior) k.pior = valor;
    const ch = nome + '|' + id; if ((aberto.get(ch) ?? -99) < quadro - 15) { k.episodios++; if (k.exemplos.length < 8) k.exemplos.push({ partida, t: +t.toFixed(2), id, clipe, valor: +valor.toFixed(1) }); } aberto.set(ch, quadro);
  };
  return {
    quadro(partida: number, t: number, corpos: CorpoA[], q: { bola?: { x: number; z: number; h: number } | null; jogadores?: { x: number; z: number; f: { id: string } }[] }) {
      quadro++; if (partida !== partidaAtual) { partidaAtual = partida; partidas++; bolaAntes = null; }
      for (const c of corpos) {
        if (!c.dono || !c.raiz.visible) continue;
        let o = ossos.get(c);
        if (!o) { o = {}; c.boneco.traverse((x) => { const n = x.name.replace(/^mixamorig:?/, ''); if ((x as THREE.Bone).isBone && PONTOS.some(([p]) => p === n)) o![n] ??= x; }); ossos.set(c, o); }
        if (PONTOS.some(([n]) => !o![n])) continue;
        corposQuadro++;
        const clipe = c.golpeNome ?? 'corrida', ant = antes.get(c.dono), p = ant?.p ?? new Float32Array(PONTOS.length * 3), seguido = ant?.quadro === quadro - 1;
        let trave = 0, placa = 0, rede: string | null = null;
        for (let i = 0; i < PONTOS.length; i++) {
          const [n, r] = PONTOS[i]!; o[n]!.getWorldPosition(V);
          const dz = Math.abs(Math.abs(V.z) - MZ), dx = Math.abs(Math.abs(V.x) - MX);
          if (V.y < ALT + 0.1) trave = Math.max(trave, r + R_TRAVE - 0.02 - Math.hypot(dx, dz));                                   // poste
          if (Math.abs(V.z) < MZ) trave = Math.max(trave, r + R_TRAVE - 0.02 - Math.hypot(dx, V.y - ALT));                        // travessão
          placa = Math.max(placa, naPlaca(V.x, V.y, V.z, r));
          if (seguido && Math.hypot(V.x - p[i * 3]!, V.z - p[i * 3 + 2]!) < 1.5) rede ??= cruzouRede(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!, V.x, V.y, V.z);
          p[i * 3] = V.x; p[i * 3 + 1] = V.y; p[i * 3 + 2] = V.z;
        }
        antes.set(c.dono, { quadro, p });
        if (trave > 0) marcar('jogador dentro da trave', trave * 100, partida, t, c.dono, clipe);
        if (placa > 0) marcar('jogador dentro da placa', placa * 100, partida, t, c.dono, clipe);
        if (rede) marcar(`jogador atravessa a rede (${rede})`, 1, partida, t, c.dono, clipe);
      }
      for (const j of q.jogadores ?? []) { const x = j.x - 52.5, z = j.z - 34, fora = Math.max(Math.abs(z) - PLACA_Z, Math.abs(z) > 8 ? Math.abs(x) - PLACA_X : -1); if (fora > 0.3) marcar('jogador além das placas', fora, partida, t, j.f.id, '2D'); }
      const b = q.bola;
      if (b) {
        quadrosDeBola++;
        const x = b.x - 52.5, y = b.h + 0.11, z = b.z - 34;
        if (b.h < -0.03) marcar('bola afundada no gramado', -b.h * 100, partida, t, 'bola', 'bola');
        if (y < ALT + 0.1 && Math.hypot(Math.abs(Math.abs(x) - MX), Math.abs(Math.abs(z) - MZ)) < 0.15) marcar('bola dentro do poste', 1, partida, t, 'bola', 'bola');
        if (naPlaca(x, y, z, 0)) marcar('bola dentro da placa', 1, partida, t, 'bola', 'bola');
        if (bolaAntes && bolaAntes.quadro === quadro - 1 && Math.hypot(x - bolaAntes.x, z - bolaAntes.z) < 3) { const r = cruzouRede(bolaAntes.x, bolaAntes.y, bolaAntes.z, x, y, z); if (r) marcar(`bola atravessa a rede (${r})`, 1, partida, t, 'bola', 'bola'); }
        bolaAntes = { x, y, z, quadro };
      }
    },
    fim(saida?: string) {
      console.log(`\nBATERIA DO AMBIENTE — ${partidas} partidas · ${quadro} quadros`);
      for (const [nome, k] of Object.entries(contas).sort((a, b) => b[1].episodios - a[1].episodios)) {
        const clipes = Object.entries(k.porClipe).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c} ${Math.round((n / k.quadros) * 100)}%`).join(' · ');
        console.log(`  ${nome.padEnd(38)} ${String(k.episodios).padStart(5)} vezes (${(k.episodios / partidas).toFixed(1)}/partida) · ${(k.quadros / 30).toFixed(1).padStart(6)} s · pior ${k.pior.toFixed(1)} | ${clipes}`);
      }
      if (!Object.keys(contas).length) console.log('  nada encontrado');
      const resumo = { partidas, quadros: quadro, corposQuadro, quadrosDeBola, contas };
      if (saida) writeFileSync(saida, JSON.stringify(resumo, null, 1));
      return resumo;
    },
  };
}
