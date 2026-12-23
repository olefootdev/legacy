/** Os Genesis digitalizados (piloto de 5 + 2ª leva de 10), e o provedor que os veste na partida 3D (ver registro.ts). */
import { malhaCheia } from '@/partida3d/corpoAtleta';
import * as THREE from 'three';
import { ELENCO_JOHN } from '../player-dna/elenco';
import type { PlayerDNA } from '../types/dna';
import { aplicarPorte, porteDoJogador, campoDoPorte, ombroNatural } from './corpoDigital';
import type { ProvedorDigital } from './registro';
import { aplicarRostoDigital, carregarCabeloLeve, carregarRosto, rostoDeDados, texturaDoCabelo, piscarSozinho, tomHex, type RostoDigital } from './rostoDigital';

import { GENESIS, type GenesisDigital } from './catalogoGenesis';
export { GENESIS, MESMO_3D, genesisDoCatalogo, type GenesisDigital } from './catalogoGenesis';
const ZERO = { ombros: 0, torax: 0, cintura: 0, quadril: 0, bracosComprimento: 0, bracosEspessura: 0, pernasComprimento: 0, coxas: 0, panturrilhas: 0, musculo: 0 };

/** O corpo como veio, por malha, e o cabelo de cada jogador já preso neste boneco. */
interface Guarda { original: Map<THREE.Mesh, THREE.BufferGeometry>; cabelos: Map<string, THREE.Object3D[]> }
const guardas = new WeakMap<THREE.Object3D, Guarda>();

/** Prefixo do jogador criado pelas fotos (src/criarJogador): `meu:<id do jogador>` no mapa. O rosto mora no aparelho. */
export const PREFIXO_CRIADO = 'meu:';

/** `mapa`: id da ficha na partida → id do Genesis (ou `meu:<id>` = o jogador criado pelas fotos neste aparelho). */
export async function criarProvedorDigital(mapa: Record<string, string>): Promise<ProvedorDigital> {
  const gente = new Map<string, { g: GenesisDigital; rosto: RostoDigital; dna: PlayerDNA; porte: Map<string, THREE.BufferGeometry>; cabeloLeve: () => Promise<Awaited<ReturnType<typeof carregarCabeloLeve>>> }>();
  await Promise.all(Object.entries(mapa).map(async ([id, gid]) => {
    let g: GenesisDigital | undefined, rosto: RostoDigital, cabeloLeve: () => ReturnType<typeof carregarCabeloLeve>;
    if (gid.startsWith(PREFIXO_CRIADO)) {
      const { lerRosto } = await import('@/criarJogador/armazem');
      const d = await lerRosto(gid.slice(PREFIXO_CRIADO.length));
      if (!d) return;   // criado em outro aparelho: fica o rosto do elenco
      rosto = await rostoDeDados({ ...d, cabelo: d.cabeloMeio });
      g = { id: `meu-${d.id}`, nome: 'Você', n: 0, gol: d.escolhas.porte === 'goleiro', altura: d.escolhas.altura, porte: d.escolhas.porte as GenesisDigital['porte'] };
      cabeloLeve = async () => ({ ...d.cabeloLeve });
    } else {
      g = GENESIS.find((x) => x.id === gid);
      if (!g) return;
      rosto = await carregarRosto(gid, false);
      const gidLeve = g.id; cabeloLeve = () => carregarCabeloLeve(gidLeve);
    }
    const b = g.gol ? ELENCO_JOHN.goleiros[0]! : ELENCO_JOHN.linha[0]!;
    gente.set(id, { g, rosto, porte: new Map(), cabeloLeve, dna: { ...b, name: g.nome, face: { ...b.face, morphs: {} }, body: { ...b.body, ...ZERO, altura: g.altura }, appearance: { ...b.appearance, tomPele: tomHex(rosto), cabelo: 'careca', corCabelo: '#0b0807', estiloBarba: 'sem', barba: 0, olhos: undefined, sobrancelha: undefined } } });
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
      const { rosto: r, g, cabeloLeve } = p, k = r.cabelo.atlas === 3 ? 0.62 : r.cabelo.tipo === 'lamina' ? 1.9 : 2.2;
      try {
        return { gol: !!g.gol, forma: r.forma, normal: r.normal, rosto: r.rosto, cabelo: await cabeloLeve(),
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
