import * as THREE from 'three';
import type { QuadroDoPalco } from '@/partidaViva/coreografo';

/**
 * O CARTÃO NO 3D (10/12, anotação do fundador: "cartão amarelo e vermelho no 3D"). Não há árbitro no campo: o cartão
 * aparece SOBRE quem levou — sobe da cabeça dele, fica 2 s e some. Tamanho fixo na tela (de perto ou da cabine dá pra
 * ler a cor). Um sprite só, a textura é feita uma vez por cor.
 */
const DURA_S = 2.6;
const MX = (x: number) => x - 52.5, MZ = (z: number) => z - 34;

function textura(cor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 88;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(4, 4, 56, 80);
  g.fillStyle = cor; g.fillRect(9, 9, 46, 70);
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 4; g.strokeRect(2, 2, 60, 84);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Cartao3D {
  private readonly sprite: THREE.Sprite;
  private readonly mat: THREE.SpriteMaterial;
  private readonly cores: Record<'amarelo' | 'vermelho', THREE.CanvasTexture>;
  constructor(cena: THREE.Scene) {
    this.cores = { amarelo: textura('#f7d117'), vermelho: textura('#e0262b') };
    this.mat = new THREE.SpriteMaterial({ map: this.cores.amarelo, depthTest: false, transparent: true, sizeAttenuation: false });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.renderOrder = 20;
    this.sprite.visible = false;
    cena.add(this.sprite);
  }

  atualizar(q: QuadroDoPalco): void {
    const c = q.cartao, t = q.t ?? 0;
    const idade = c ? t - c.t : Infinity;
    const j = c && idade >= 0 && idade < DURA_S ? q.jogadores.find((p) => p.f.id === c.id) : undefined;
    if (!c || !j) { this.sprite.visible = false; return; }
    if (this.mat.map !== this.cores[c.cor]) { this.mat.map = this.cores[c.cor]; this.mat.needsUpdate = true; }
    // sobe da cabeça (0,25 s), fica, e some no fim
    const sobe = Math.min(1, idade / 0.25), some = Math.min(1, (DURA_S - idade) / 0.3);
    this.sprite.position.set(MX(j.x), 2.15 + 0.55 * sobe, MZ(j.z));
    this.mat.opacity = Math.min(sobe, some);
    this.sprite.scale.set(0.032, 0.044, 1);
    this.sprite.visible = true;
  }
}
