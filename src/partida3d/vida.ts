/**
 * ATLETA 3D — ROSTO VIVO. O atleta v2 traz morph targets no rosto (piscar, apertar,
 * sobrancelha_*, boca_aberta, sorriso, triste, comprime, nariz) e nos olhos (olhar_*).
 * Aqui eles ganham vida: pisca em intervalos irregulares, o olhar dá pequenos saltos
 * (ou segue um alvo) e a EMOÇÃO do momento entra suave. Só desenho — não decide jogo.
 */
import * as THREE from 'three';

export type Emocao = 'neutro' | 'foco' | 'esforco' | 'grito' | 'alegre' | 'triste';

const EMOCOES: Record<Emocao, Record<string, number>> = {
  neutro: {},
  foco: { sobrancelha_baixo: 0.5, comprime: 0.25, apertar: 0.15 },
  esforco: { sobrancelha_baixo: 0.6, apertar: 0.35, boca_aberta: 0.3, nariz: 0.5 },
  grito: { boca_aberta: 0.95, sorriso: 0.55, apertar: 0.5, sobrancelha_cima: 0.35, nariz: 0.3 },
  alegre: { sorriso: 0.85, apertar: 0.3, sobrancelha_cima: 0.15 },
  triste: { triste: 0.75, sobrancelha_triste: 0.9, comprime: 0.2 },
};
const NOMES = ['apertar', 'sobrancelha_baixo', 'sobrancelha_cima', 'sobrancelha_triste', 'boca_aberta', 'sorriso', 'triste', 'comprime', 'nariz'];

export class RostoVivo {
  private malhas: THREE.Mesh[] = [];
  private atual: Record<string, number> = {};
  private proxPiscada: number;
  private piscando = -1;
  private olhar = new THREE.Vector2();
  private olharAlvo = new THREE.Vector2();
  private proxOlhar = 0.5;
  private t = 0;
  emocao: Emocao = 'neutro';

  constructor(cena: THREE.Object3D, semente = Math.random()) {
    cena.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.morphTargetDictionary) this.malhas.push(m); });
    this.proxPiscada = 0.5 + semente * 3;
    this.t = semente * 10;
  }

  get temRosto(): boolean { return this.malhas.length > 0; }

  private por(nome: string, v: number): void {
    for (const m of this.malhas) {
      const i = m.morphTargetDictionary![nome];
      if (i !== undefined) m.morphTargetInfluences![i] = v;
    }
  }

  atualizar(dt: number): void {
    if (!this.malhas.length) return;
    this.t += dt;
    // Emoção: entra em ~0,25 s.
    const alvo = EMOCOES[this.emocao];
    const k = 1 - Math.exp(-dt * 7);
    for (const n of NOMES) {
      const a = this.atual[n] ?? 0;
      let v = a + ((alvo[n] ?? 0) - a) * k;
      // Grito respira (a boca não fica travada aberta).
      if (n === 'boca_aberta' && this.emocao === 'grito') v *= 0.85 + 0.15 * Math.sin(this.t * 5.5);
      this.atual[n] = a + ((alvo[n] ?? 0) - a) * k;
      this.por(n, v);
    }
    // Piscar: 0,13 s, a cada 2–6 s (às vezes duas seguidas).
    this.proxPiscada -= dt;
    if (this.proxPiscada <= 0 && this.piscando < 0) { this.piscando = 0; this.proxPiscada = Math.random() < 0.2 ? 0.35 : 2 + Math.random() * 4; }
    let pisca = 0;
    if (this.piscando >= 0) {
      this.piscando += dt;
      const u = this.piscando / 0.13;
      pisca = u < 1 ? Math.sin(u * Math.PI) : 0;
      if (u >= 1) this.piscando = -1;
    }
    this.por('piscar', Math.min(1, pisca + (this.emocao === 'triste' ? 0.12 : 0)));
    // Olhar: pequenos saltos (sacadas) em volta do centro.
    this.proxOlhar -= dt;
    if (this.proxOlhar <= 0) {
      this.proxOlhar = 0.6 + Math.random() * 2.2;
      this.olharAlvo.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.5);
      if (Math.random() < 0.35) this.olharAlvo.set(0, 0);
    }
    this.olhar.lerp(this.olharAlvo, 1 - Math.exp(-dt * 18));
    this.por('olhar_esq', Math.max(0, this.olhar.x));
    this.por('olhar_dir', Math.max(0, -this.olhar.x));
    this.por('olhar_cima', Math.max(0, this.olhar.y));
    this.por('olhar_baixo', Math.max(0, -this.olhar.y));
  }
}
