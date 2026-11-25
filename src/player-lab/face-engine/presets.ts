/**
 * FACE LIBRARY — 30 bases de rosto. Cada preset é uma combinação de controles reais (os mesmos
 * morphs do arquivo), organizada pelas categorias da biblioteca. Não são 30 esculturas: são 30
 * pontos de partida anatômicos em cima da cabeça-base do MakeHuman (CC0). Rosto de jogador real
 * exige escultura própria + autorização de imagem (ver docs/PLAYER-LAB.md).
 */
import { rostoPlausivel } from './controles';

export type CategoriaRosto = 'Estreitos' | 'Largos' | 'Alongados' | 'Arredondados' | 'Mandíbula forte' | 'Mandíbula suave' | 'Nariz largo' | 'Nariz estreito' | 'Estrutura óssea' | 'Idades';
export interface PresetRosto { id: string; nome: string; categoria: CategoriaRosto; morphs: Record<string, number> }

const p = (id: string, nome: string, categoria: CategoriaRosto, morphs: Record<string, number>): PresetRosto => ({ id, nome, categoria, morphs: rostoPlausivel(morphs) });

export const PRESETS_ROSTO: PresetRosto[] = [
  p('base', 'Base', 'Estrutura óssea', {}),
  p('face_01', 'Estreito seco', 'Estreitos', { rosto_largura: -0.6, bochechas: -0.5, macas: 0.4, queixo_largura: -0.3, nariz_largura: -0.3 }),
  p('face_02', 'Estreito jovem', 'Estreitos', { rosto_largura: -0.5, idade: -0.5, labio_inferior: 0.3, olhos_tamanho: 0.3, mandibula: -0.3 }),
  p('face_03', 'Estreito anguloso', 'Estreitos', { rosto_largura: -0.45, formato_quadrado: 0.3, queixo_frente: 0.4, nariz_ponte: 0.5, sobrancelha_altura: -0.3 }),
  p('face_04', 'Largo forte', 'Largos', { rosto_largura: 0.6, mandibula: 0.6, queixo_largura: 0.5, nariz_largura: 0.3, olhos_distancia: 0.2 }),
  p('face_05', 'Largo cheio', 'Largos', { rosto_largura: 0.55, bochechas: 0.5, formato_redondo: 0.3, labio_superior: 0.3, labio_inferior: 0.3 }),
  p('face_06', 'Largo de maçãs altas', 'Largos', { rosto_largura: 0.4, macas: 0.8, bochechas: -0.3, olhos_inclinacao: 0.3, queixo_largura: -0.2 }),
  p('face_07', 'Alongado clássico', 'Alongados', { rosto_comprimento: 0.6, formato_redondo: -0.4, nariz_comprimento: 0.4, queixo_altura: 0.3 }),
  p('face_08', 'Alongado de testa alta', 'Alongados', { rosto_comprimento: 0.45, testa_altura: 0.7, rosto_largura: -0.2, sobrancelha_altura: 0.2, boca_altura: -0.2 }),
  p('face_09', 'Alongado de queixo longo', 'Alongados', { rosto_comprimento: 0.4, queixo_altura: 0.8, queixo_frente: 0.3, mandibula: 0.2, nariz_ponta: -0.3 }),
  p('face_10', 'Redondo jovem', 'Arredondados', { formato_redondo: 0.7, bochechas: 0.4, idade: -0.4, queixo_frente: -0.3, nariz_tamanho: -0.3 }),
  p('face_11', 'Redondo robusto', 'Arredondados', { formato_redondo: 0.6, rosto_largura: 0.3, bochechas: 0.6, nariz_largura: 0.4, labio_inferior: 0.3 }),
  p('face_12', 'Oval suave', 'Arredondados', { formato_quadrado: -0.7, mandibula: -0.4, macas: 0.2, olhos_tamanho: 0.2 }),
  p('face_13', 'Mandíbula de zagueiro', 'Mandíbula forte', { mandibula: 0.9, queixo_largura: 0.7, formato_quadrado: 0.5, sobrancelha_altura: -0.4, palpebras: 0.3 }),
  p('face_14', 'Queixo projetado', 'Mandíbula forte', { mandibula: 0.6, queixo_frente: 0.9, queixo_altura: 0.3, nariz_ponte: 0.3 }),
  p('face_15', 'Quadrado seco', 'Mandíbula forte', { formato_quadrado: 0.8, mandibula: 0.7, bochechas: -0.6, macas: 0.5 }),
  p('face_16', 'Queixo fino', 'Mandíbula suave', { mandibula: -0.7, queixo_largura: -0.7, queixo_frente: -0.2, formato_quadrado: -0.4 }),
  p('face_17', 'Queixo recuado', 'Mandíbula suave', { queixo_frente: -0.8, mandibula: -0.4, labio_inferior: 0.3, nariz_tamanho: 0.3 }),
  p('face_18', 'Suave de bochecha', 'Mandíbula suave', { mandibula: -0.5, bochechas: 0.5, queixo_altura: -0.4, idade: -0.2 }),
  p('face_19', 'Nariz largo e baixo', 'Nariz largo', { nariz_largura: 0.9, nariz_narinas: 0.7, nariz_ponte: -0.5, labio_superior: 0.5, labio_inferior: 0.5 }),
  p('face_20', 'Nariz largo e forte', 'Nariz largo', { nariz_largura: 0.7, nariz_tamanho: 0.6, nariz_narinas: 0.4, mandibula: 0.3, macas: 0.3 }),
  p('face_21', 'Nariz largo arrebitado', 'Nariz largo', { nariz_largura: 0.6, nariz_ponta: 0.6, nariz_comprimento: -0.4, olhos_distancia: 0.3 }),
  p('face_22', 'Nariz fino e reto', 'Nariz estreito', { nariz_largura: -0.8, nariz_narinas: -0.5, nariz_ponte: -0.2, nariz_comprimento: 0.3 }),
  p('face_23', 'Nariz fino aquilino', 'Nariz estreito', { nariz_largura: -0.6, nariz_ponte: 0.9, nariz_ponta: -0.5, nariz_comprimento: 0.5, queixo_frente: 0.2 }),
  p('face_24', 'Nariz pequeno', 'Nariz estreito', { nariz_tamanho: -0.7, nariz_largura: -0.4, nariz_comprimento: -0.4, olhos_tamanho: 0.3 }),
  p('face_25', 'Olhos fundos, testa forte', 'Estrutura óssea', { testa_frente: 0.8, sobrancelha_altura: -0.6, palpebras: 0.5, macas: 0.4, olhos_tamanho: -0.3 }),
  p('face_26', 'Olhos puxados', 'Estrutura óssea', { olhos_inclinacao: 0.8, palpebras: 0.6, macas: 0.5, nariz_ponte: -0.6, rosto_largura: 0.25, olhos_distancia: 0.3 }),
  p('face_27', 'Olhos afastados, boca larga', 'Estrutura óssea', { olhos_distancia: 0.8, boca_largura: 0.7, nariz_largura: 0.3, testa_altura: 0.2 }),
  p('face_28', 'Orelhas abertas, rosto magro', 'Estrutura óssea', { orelhas_abertura: 0.8, orelhas_tamanho: 0.4, bochechas: -0.5, rosto_largura: -0.25, nariz_comprimento: 0.3 }),
  p('face_29', 'Garoto da base', 'Idades', { idade: -0.9, bochechas: 0.3, mandibula: -0.3, olhos_tamanho: 0.4, nariz_tamanho: -0.3, labio_superior: 0.2 }),
  p('face_30', 'Veterano', 'Idades', { idade: 0.9, bochechas: -0.3, palpebras: 0.5, sobrancelha_altura: -0.3, nariz_tamanho: 0.3, queixo_largura: 0.2 }),
];
export const presetDeRosto = (id: string): PresetRosto => PRESETS_ROSTO.find((x) => x.id === id) ?? PRESETS_ROSTO[0]!;
