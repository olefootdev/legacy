/** Os Genesis digitalizados (piloto de 5 + 2ª leva de 10), e o provedor que os veste na partida 3D (ver registro.ts). */
import { malhaCheia } from '@/partida3d/corpoAtleta';
import * as THREE from 'three';
import { ELENCO_JOHN } from '../player-dna/elenco';
import type { PlayerDNA } from '../types/dna';
import { PORTES, aplicarPorte, porteDoJogador, campoDoPorte, ombroNatural } from './corpoDigital';
import type { ProvedorDigital } from './registro';
import { aplicarRostoDigital, carregarCabeloLeve, carregarRosto, texturaDoCabelo, piscarSozinho, tomHex, type RostoDigital } from './rostoDigital';

export interface GenesisDigital { id: string; nome: string; n: number; gol?: boolean; altura: number; porte: keyof typeof PORTES; /** Cabeça Premium (docs/ATLETA-PREMIUM.md), fora do git. */ premium?: string }
export const GENESIS: GenesisDigital[] = [
  { id: '007', nome: 'Bruno Guina', n: 8, altura: 1.77, porte: 'magro' },
  { id: '012', nome: 'Gui Nunez', n: 9, altura: 1.81, porte: 'robusto' },
  { id: '006', nome: 'Augusto Bobby', n: 10, altura: 1.79, porte: 'atletico' },
  { id: '045', nome: 'Sun Tsung', n: 2, altura: 1.75, porte: 'forte' },
  { id: '032', nome: 'Murilo Garcia', n: 1, gol: true, altura: 1.9, porte: 'goleiro' },
  // 2ª leva (30/11)
  { id: '004', nome: 'Ahmad Al-Kuwari', n: 11, altura: 1.78, porte: 'atletico' },
  { id: '010', nome: 'Flavio Medina', n: 5, altura: 1.82, porte: 'forte' },
  { id: '011', nome: 'Eurico Freddy', n: 15, altura: 1.86, porte: 'forte' },
  { id: '016', nome: 'Henrine Tito', n: 7, altura: 1.79, porte: 'atletico' },
  { id: '019', nome: 'Joel Andinho', n: 3, altura: 1.84, porte: 'magro' },
  { id: '025', nome: 'Luca Preto', n: 6, altura: 1.76, porte: 'atletico' },
  { id: '034', nome: 'Mathias Jimenez', n: 18, altura: 1.77, porte: 'atletico' },
  { id: '042', nome: 'Satto Nakamoto', n: 4, altura: 1.83, porte: 'forte' },
  { id: '044', nome: 'Luiz Spiner', n: 12, gol: true, altura: 1.88, porte: 'goleiro' },
  { id: '046', nome: 'Patrick Taliano', n: 19, altura: 1.8, porte: 'robusto' },
  // 3ª leva (30/11)
  { id: '001', nome: 'Adrien Ayo', n: 14, altura: 1.78, porte: 'atletico' },
  { id: '014', nome: 'Helinho', n: 13, altura: 1.74, porte: 'magro' },
  { id: '020', nome: 'John Malby', n: 22, altura: 1.83, porte: 'forte' },
  { id: '022', nome: 'Julio Camargo', n: 16, altura: 1.79, porte: 'atletico' },
  { id: '026', nome: 'Lyov Miroslav', n: 23, gol: true, altura: 1.9, porte: 'goleiro' },
  { id: '029', nome: 'Marinho Souza', n: 20, altura: 1.75, porte: 'magro' },
  { id: '030', nome: 'Martine Pache', n: 21, altura: 1.8, porte: 'atletico' },
  { id: '037', nome: 'Aljariri Rahman', n: 25, altura: 1.81, porte: 'atletico' },
  { id: '039', nome: 'Sanjay Ravi', n: 24, gol: true, altura: 1.87, porte: 'goleiro' },
  { id: '043', nome: 'Savinho Davila', n: 17, altura: 1.72, porte: 'magro' },
  { id: '049', nome: 'Victor Suarez', n: 26, altura: 1.77, porte: 'atletico' },
  // 4ª leva (30/11): cabelo longo, gorro, moicano, sorriso fechado, tatuagem
  { id: '008', nome: 'Adriano Carioca', n: 27, altura: 1.83, porte: 'robusto' },
  { id: '009', nome: 'Felipe Ybere', n: 28, altura: 1.73, porte: 'magro' },
  { id: '017', nome: 'James Oliver', n: 29, altura: 1.86, porte: 'forte' },
  { id: '021', nome: 'Juan Figueroa', n: 30, altura: 1.78, porte: 'atletico' },
  { id: '031', nome: 'Moacir Ruda', n: 31, altura: 1.74, porte: 'magro' },
  { id: '033', nome: 'Omar Khalid', n: 32, gol: true, altura: 1.87, porte: 'goleiro' },
  { id: '036', nome: 'Polk Idea', n: 33, altura: 1.88, porte: 'forte' },
  { id: '047', nome: 'Dario Tcheco', n: 34, altura: 1.79, porte: 'atletico' },
  { id: '048', nome: 'Caue Ubirajara', n: 35, altura: 1.8, porte: 'robusto' },
  { id: '050', nome: 'Zimbabwe Konolulo', n: 36, gol: true, altura: 1.92, porte: 'goleiro' },
  // 5ª leva (11/12): os 3 que só tinham card dourado/sépia (cor refeita por scripts/digitalizar/colorir_card.py)
  { id: '013', nome: 'Bernard Gustave', n: 37, altura: 1.78, porte: 'atletico' },
  { id: '028', nome: 'Marcelinho Souza', n: 38, altura: 1.8, porte: 'atletico' },
  { id: '040', nome: 'Ruiz Pacheco', n: 39, altura: 1.84, porte: 'forte' },
  // Jogador real sob contrato (refeito do zero em 11/12: forma do rosto do UIKA, pele do close neutro): *_900.* fora do git.
  { id: '900', nome: 'Diego Lugano', n: 2, altura: 1.88, porte: 'forte' },
];
/**
 * Edições especiais (raridade) do catálogo GEN-001…050 que são a MESMA pessoa de outro card: usam o 3D dele.
 * (O 015 é o Helinho num retrato antigo, sépia — o rosto do card não bate com o 014; fica no 014 até haver decisão.)
 */
export const MESMO_3D: Record<string, string> = {
  '002': '001', '003': '001', '005': '004', '015': '014', '018': '019', '023': '022', '024': '022', '027': '026', '035': '034', '038': '037', '041': '040',
};
/** Id do catálogo (GEN-xxx ou xxx) → id do Genesis com 3D, ou null se ele ainda não tem. */
export function genesisDoCatalogo(id: string): string | null {
  const n = id.replace(/^GEN-/, ''), alvo = MESMO_3D[n] ?? n;
  return GENESIS.some((g) => g.id === alvo) ? alvo : null;
}
const ZERO = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };

/** O corpo como veio, por malha, e o cabelo de cada jogador já preso neste boneco. */
interface Guarda { original: Map<THREE.Mesh, THREE.BufferGeometry>; cabelos: Map<string, THREE.Object3D[]> }
const guardas = new WeakMap<THREE.Object3D, Guarda>();

/** `mapa`: id da ficha na partida → id do Genesis. */
export async function criarProvedorDigital(mapa: Record<string, string>): Promise<ProvedorDigital> {
  const gente = new Map<string, { g: GenesisDigital; rosto: RostoDigital; dna: PlayerDNA; porte: Map<string, THREE.BufferGeometry> }>();
  await Promise.all(Object.entries(mapa).map(async ([id, gid]) => {
    const g = GENESIS.find((x) => x.id === gid);
    if (!g) return;
    const rosto = await carregarRosto(gid, false), b = g.gol ? ELENCO_JOHN.goleiros[0]! : ELENCO_JOHN.linha[0]!;
    gente.set(id, { g, rosto, porte: new Map(), dna: { ...b, name: g.nome, face: { ...b.face, morphs: {} }, body: { ...b.body, ...ZERO, altura: g.altura }, appearance: { ...b.appearance, tomPele: tomHex(rosto), cabelo: 'careca', corCabelo: '#0b0807', estiloBarba: 'sem', barba: 0, olhos: undefined, sobrancelha: undefined } } });
  }));
  const fases = new Map([...gente.keys()].map((id, i) => [id, i + 1]));
  return {
    ids: [...gente.keys()],
    tem: (id) => gente.has(id),
    dna: (id) => gente.get(id)?.dna,
    vestir(boneco, id) {
      malhaCheia(boneco);
      let gu = guardas.get(boneco);
      const p = id ? gente.get(id) : undefined;
      if (!gu) {
        if (!p) return;   // nunca vestiu ninguém: não há o que devolver
        gu = { original: new Map(), cabelos: new Map() };
        boneco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) gu!.original.set(m, m.geometry); });
        guardas.set(boneco, gu);
      }
      for (const [m, g] of gu.original) m.geometry = g;
      for (const l of gu.cabelos.values()) for (const o of l) o.visible = false;
      boneco.userData.uPisca = undefined;
      if (!id || !p) return;
      aplicarPorte(boneco, porteDoJogador(p.g.id, p.g.porte), p.porte);
      let cab = gu.cabelos.get(id);
      const novos = aplicarRostoDigital(boneco, p.rosto, !cab);
      if (!cab) { cab = novos; gu.cabelos.set(id, cab); }
      for (const o of cab) o.visible = true;
    },
    quadro(boneco, id, t) {
      ombroNatural(boneco);
      if (gente.has(id)) piscarSozinho(boneco, t, fases.get(id)!);
    },
    async leve(id) {
      const p = gente.get(id);
      if (!p) return undefined;
      const { rosto: r, g } = p, k = r.cabelo.atlas === 3 ? 0.62 : r.cabelo.tipo === 'lamina' ? 1.9 : 2.2;
      try {
        return { gol: !!g.gol, forma: r.forma, normal: r.normal, rosto: r.rosto, cabelo: await carregarCabeloLeve(g.id),
          corCabelo: [r.cabelo.cor[0]! * k, r.cabelo.cor[1]! * k, r.cabelo.cor[2]! * k], mecha: r.cabelo.mecha as [number, number, number] | undefined, fio: texturaDoCabelo(r.cabelo.tipo, r.cabelo), mover: (os) => campoDoPorte(os, porteDoJogador(g.id, g.porte)) };
      } catch (e) { console.warn('[digital] sem cabelo leve', g.id, e); return undefined; }
    },
    cores(id) {
      const p = gente.get(id);
      if (!p) return undefined;
      // jogador real: a cor vem medida (pele) e o cabelo tem a cor na textura — aqui vale a média dela
      if (p.rosto.pele) return { pele: `#${new THREE.Color().setRGB(...(p.rosto.pele as [number, number, number]), THREE.SRGBColorSpace).getHexString()}`, cabelo: '#3a2818' };
      // a textura do John já é pele: o corpo leve leva o tom dela × o do jogador
      const c = p.rosto.cabelo.cor, k = 2.2;
      return { pele: `#${new THREE.Color(...p.rosto.palp.map((x) => Math.min(1, x / 0.74)) as [number, number, number]).getHexString()}`, cabelo: `#${new THREE.Color(c[0]! * k, c[1]! * k, c[2]! * k).getHexString()}` };
    },
  };
}
