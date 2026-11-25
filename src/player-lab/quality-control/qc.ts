/**
 * PLAYER QUALITY CONTROL — indicadores automáticos por atleta. Eles INFORMAM; quem aprova é
 * o usuário (status só muda por decisão explícita — ver `podeAprovar`).
 */
import * as THREE from 'three';
import { CONTROLES_ROSTO, ENERGIA_MAX, energiaDoRosto } from '../face-engine/controles';
import { temRostoEditavel } from '../face-engine/aplicar';
import { inspecionar, type RelatorioDeArquivo } from '../export-engine/exportar';
import { MEDIDAS_CORPO, type PlayerDNA } from '../types/dna';

export type AreaQc = 'face' | 'anatomia' | 'materiais' | 'cabelo' | 'uniforme' | 'rig' | 'animacoes' | 'performance' | 'arquivo';
export const AREAS_QC: { id: AreaQc; rotulo: string }[] = [
  { id: 'face', rotulo: 'Rosto' }, { id: 'anatomia', rotulo: 'Anatomia' }, { id: 'materiais', rotulo: 'Materiais' }, { id: 'cabelo', rotulo: 'Cabelo' },
  { id: 'uniforme', rotulo: 'Uniforme' }, { id: 'rig', rotulo: 'Esqueleto' }, { id: 'animacoes', rotulo: 'Animações' }, { id: 'performance', rotulo: 'Desempenho' }, { id: 'arquivo', rotulo: 'Arquivo' },
];
export type EstadoQc = 'ok' | 'atencao' | 'falha' | 'pendente';
export interface IndicadorQc { estado: EstadoQc; nota: number; detalhes: string[] }
export type RelatorioQc = Record<AreaQc, IndicadorQc>;

/**
 * Orçamento do nível STANDARD (corpo animado do lance), tirado da MEDIÇÃO dos corpos em uso
 * (docs/PLAYER-LAB.md § Desempenho): os 4 portes com cabelo curto têm 37,5–38,3 mil triângulos e
 * 12 peças; o lance roda 10 corpos destes a 60 fps no notebook de referência. O teto fica ~10%
 * acima do maior medido (cabelo comprido chega a 39,8 mil).
 */
export const ORCAMENTO = { triangulos: 42000, desenhos: 16, texturas: 6 };
/** Clipes que precisam ser VISTOS antes de aprovar (deformação de ombro, quadril, joelho). */
export const CLIPES_OBRIGATORIOS = ['parado', 'corrida', 'chute'];

const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
const ind = (detalhes: string[], falhas: number, alertas: number, pendente = false): IndicadorQc => ({
  estado: falhas ? 'falha' : pendente ? 'pendente' : alertas ? 'atencao' : 'ok', nota: Math.max(0, 100 - falhas * 45 - alertas * 15 - (pendente ? 30 : 0)), detalhes,
});

export interface MedidasDeCena { desenhos: number; triangulosDesenhados: number; fps?: number; clipesProntos: string[] }

export function avaliar(boneco: THREE.Object3D, d: PlayerDNA, cena: MedidasDeCena): RelatorioQc {
  const arq: RelatorioDeArquivo = inspecionar(boneco, 0);
  // rosto
  const fd: string[] = []; let ff = 0, fa = 0;
  if (!temRostoEditavel(boneco)) { ff++; fd.push('o arquivo do corpo não tem os morphs de rosto (gere de novo com o gerador atual)'); }
  const energia = energiaDoRosto(d.face.morphs);
  if (energia > ENERGIA_MAX * 0.85) { fa++; fd.push(`rosto no limite da plausibilidade (${energia.toFixed(1)} de ${ENERGIA_MAX})`); }
  const extremos = Object.entries(d.face.morphs).filter(([, v]) => Math.abs(v) > 0.9).map(([k]) => CONTROLES_ROSTO[k]?.rotulo ?? k);
  if (extremos.length > 2) { fa++; fd.push(`controles no fim do curso: ${extremos.slice(0, 4).join(', ')}`); }
  if (!Object.keys(d.face.morphs).length) { fa++; fd.push('rosto-base sem nenhuma alteração (igual ao de qualquer outro atleta sem edição)'); }
  if (!fd.length) fd.push(`${Object.keys(d.face.morphs).length} controles ativos, dentro da faixa`);
  // anatomia
  const ad: string[] = []; let aa = 0;
  const fortes = MEDIDAS_CORPO.filter((m) => Math.abs(d.body[m]) > 0.85);
  if (fortes.length > 2) { aa++; ad.push(`medidas no fim do curso: ${fortes.join(', ')}`); }
  if (d.body.pernasComprimento - d.body.bracosComprimento > 1.2 || d.body.bracosComprimento - d.body.pernasComprimento > 1.2) { aa++; ad.push('braço e perna muito desproporcionais entre si'); }
  if (d.body.cintura - d.body.torax > 0.9) { aa++; ad.push('cintura bem mais larga que o tórax'); }
  if (!ad.length) ad.push(`${d.body.altura.toFixed(2)} m, proporções dentro da faixa`);
  // materiais
  const md: string[] = []; let mf = 0, ma = 0;
  let semTextura = 0;
  boneco.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const mat = m.material as THREE.MeshStandardMaterial | undefined;
    if (!mat) { mf++; md.push(`${m.name}: sem material`); return; }
    const nome = (m.userData.matOriginal as string | undefined) ?? mat.name;
    if (/^(pele|olhos|cabelo|sobrancelha|cilios|dentes)/.test(nome)) {
      const img = mat.map?.image as { width?: number; complete?: boolean } | undefined;
      if (!mat.map || !img || img.complete === false || !img.width) semTextura++;
    }
  });
  if (semTextura) { ma++; md.push(`${semTextura} textura(s) ainda não carregada(s) ou faltando`); }
  if (!md.length) md.push('pele, olhos, cabelo e uniforme com material e textura');
  // cabelo
  const cd: string[] = []; let cf = 0, ca = 0;
  let temCorte = d.appearance.cabelo === 'careca';
  boneco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.userData.matOriginal as string | undefined) === `cabelo_${d.appearance.cabelo}`) temCorte = true; });
  if (!temCorte) { cf++; cd.push(`o corte "${d.appearance.cabelo}" não existe neste arquivo de corpo`); }
  if (d.appearance.cabelo === 'afro01' && d.appearance.pele !== 'young_african_male' && !d.body.base.startsWith('comprado')) { ca++; cd.push('corte afro com pele que não combina (confira se é intencional)'); }
  if (Math.abs(d.face.morphs.rosto_largura ?? 0) > 0.7 || Math.abs(d.face.morphs.testa_altura ?? 0) > 0.7) { ca++; cd.push('formato de cabeça extremo: confira se a pele não atravessa o cabelo'); }
  if (!cd.length) cd.push(d.appearance.cabelo === 'careca' ? 'careca' : `corte ${d.appearance.cabelo}`);
  // uniforme
  const ud: string[] = []; let ua = 0;
  const num = d.uniform.detalhe ?? '#d4b06a';
  if (Math.abs(lum(num) - lum(d.uniform.camisa)) < 0.22) { ua++; ud.push('número com pouco contraste na camisa'); }
  if (!d.uniform.nome.trim()) { ua++; ud.push('sem nome nas costas'); }
  if (Math.abs(lum(d.uniform.camisa) - lum(d.uniform.calcao)) < 0.04 && d.uniform.camisa !== d.uniform.calcao) { ua++; ud.push('camisa e calção quase da mesma cor'); }
  if (!ud.length) ud.push(`nº ${d.uniform.numero} · ${d.uniform.nome}`);
  // esqueleto
  const rd: string[] = []; let rf = 0, ra = 0;
  if (arq.ossosFaltando.length) { rf++; rd.push(`faltam ossos: ${arq.ossosFaltando.slice(0, 5).join(', ')}`); }
  const esqueletos = new Set<THREE.Skeleton>();
  boneco.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (sm.isSkinnedMesh && sm.visible) esqueletos.add(sm.skeleton); });
  if (esqueletos.size > 1) { ra++; rd.push(`${esqueletos.size} esqueletos separados (o ideal é 1: pesa na placa)`); }
  for (const e of arq.erros.filter((x) => x.includes('pesos'))) { rf++; rd.push(e); }
  if (!rd.length) rd.push(`${arq.ossos} ossos, ${arq.malhasComPele} peças presas a 1 esqueleto`);
  // animações
  const nd: string[] = []; let nf = 0;
  const faltam = CLIPES_OBRIGATORIOS.filter((c) => !d.qc.animTestadas.includes(c));
  if (!cena.clipesProntos.length) { nf++; nd.push('nenhum clipe redirecionado pra este corpo'); }
  if (faltam.length) nd.push(`falta ver no Animation Lab: ${faltam.join(', ')}`);
  else nd.push(`${d.qc.animTestadas.length} clipes vistos`);
  // desempenho
  const pd: string[] = []; let pa = 0;
  if (arq.triangulos > ORCAMENTO.triangulos) { pa++; pd.push(`${arq.triangulos.toLocaleString('pt-BR')} triângulos (orçamento ${ORCAMENTO.triangulos.toLocaleString('pt-BR')})`); }
  if (cena.desenhos > ORCAMENTO.desenhos) { pa++; pd.push(`${cena.desenhos} desenhos por quadro (orçamento ${ORCAMENTO.desenhos})`); }
  if (cena.fps !== undefined && cena.fps < 30) { pa++; pd.push(`${Math.round(cena.fps)} quadros por segundo no editor`); }
  if (!pd.length) pd.push(`${arq.triangulos.toLocaleString('pt-BR')} triângulos · ${cena.desenhos} desenhos${cena.fps ? ` · ${Math.round(cena.fps)} fps` : ''}`);
  // arquivo
  const ex = d.qc.exportacao;
  const qd: string[] = ex ? [ex.ok ? `exportado e reaberto: ${(ex.bytes / 1e6).toFixed(2)} MB, ${ex.ossos} ossos` : 'a última exportação falhou na reimportação', ...ex.avisos] : ['ainda não exportado'];
  return {
    face: ind(fd, ff, fa), anatomia: ind(ad, 0, aa), materiais: ind(md, mf, ma), cabelo: ind(cd, cf, ca), uniforme: ind(ud, 0, ua), rig: ind(rd, rf, ra),
    animacoes: ind(nd, nf, 0, faltam.length > 0), performance: ind(pd, 0, pa), arquivo: ind(qd, ex && !ex.ok ? 1 : 0, ex?.avisos.length ? 1 : 0, !ex),
  };
}

/** Aprovar exige: nada em falha e os clipes obrigatórios vistos. (Exportar vem depois de aprovar.) */
export function podeAprovar(r: RelatorioQc): { pode: boolean; motivos: string[] } {
  const motivos: string[] = [];
  for (const a of AREAS_QC) {
    if (a.id === 'arquivo') continue;
    const i = r[a.id];
    if (i.estado === 'falha') motivos.push(`${a.rotulo}: ${i.detalhes[0]}`);
    if (a.id === 'animacoes' && i.estado === 'pendente') motivos.push(`Animações: ${i.detalhes[0]}`);
  }
  return { pode: motivos.length === 0, motivos };
}
