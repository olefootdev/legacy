/** DNA → a parte da PESSOA que o shader do atleta entende (pele, cabelo, barba). Sem three: a partida importa daqui. */
import type { Uniforme } from '@/partida3d/uniforme3d';
import type { PlayerDNA } from '../types/dna';

export function visualDoDna(d: PlayerDNA): Pick<Uniforme, 'pele' | 'tomPele' | 'cabelo' | 'corCabelo' | 'barba' | 'estiloBarba' | 'olhos' | 'sobrancelha'> {
  const a = d.appearance;
  return {
    pele: a.pele, tomPele: a.tomPele, cabelo: a.cabelo, corCabelo: a.corCabelo, olhos: a.olhos, sobrancelha: a.sobrancelha,
    barba: a.estiloBarba === 'sem' ? 0 : a.barba, estiloBarba: a.estiloBarba === 'sem' ? 'rala' : a.estiloBarba,
  };
}
