/**
 * FACE ENGINE — os controles de rosto. Cada controle liga DOIS morph targets reais do arquivo
 * do atleta (`f_<id>_p` e `f_<id>_n`, gravados por scripts/atleta3d/gerar_atleta.py a partir dos
 * alvos do MakeHuman). O valor vai de −1 a +1; `max` é a influência no fim do curso (os alvos de
 * cabeça inteira ficam abaixo de 1: acima disso o rosto deixa de ser plausível; os de traço local
 * — nariz, lábio, maçã, mandíbula — vão a 1,5, porque o alvo cheio do MakeHuman é discreto).
 */
export type GrupoRosto = 'Formato' | 'Testa' | 'Maçãs e bochechas' | 'Mandíbula e queixo' | 'Nariz' | 'Olhos' | 'Sobrancelhas' | 'Boca' | 'Orelhas';

export interface ControleRosto { rotulo: string; grupo: GrupoRosto; menos: string; mais: string; max: number }

export const CONTROLES_ROSTO: Record<string, ControleRosto> = {
  rosto_largura: { rotulo: 'Largura do rosto', grupo: 'Formato', menos: 'estreito', mais: 'largo', max: 0.5 },
  rosto_comprimento: { rotulo: 'Comprimento do rosto', grupo: 'Formato', menos: 'curto', mais: 'longo', max: 0.5 },
  formato_quadrado: { rotulo: 'Oval ↔ quadrado', grupo: 'Formato', menos: 'oval', mais: 'quadrado', max: 0.8 },
  formato_redondo: { rotulo: 'Retangular ↔ redondo', grupo: 'Formato', menos: 'retangular', mais: 'redondo', max: 0.8 },
  idade: { rotulo: 'Idade visual', grupo: 'Formato', menos: 'jovem', mais: 'maduro', max: 0.8 },
  testa_altura: { rotulo: 'Altura da testa', grupo: 'Testa', menos: 'baixa', mais: 'alta', max: 0.6 },
  testa_frente: { rotulo: 'Projeção da testa', grupo: 'Testa', menos: 'recuada', mais: 'saliente', max: 0.8 },
  macas: { rotulo: 'Maçãs do rosto', grupo: 'Maçãs e bochechas', menos: 'suaves', mais: 'marcadas', max: 1.5 },
  bochechas: { rotulo: 'Volume das bochechas', grupo: 'Maçãs e bochechas', menos: 'secas', mais: 'cheias', max: 1 },
  mandibula: { rotulo: 'Mandíbula', grupo: 'Mandíbula e queixo', menos: 'suave', mais: 'forte', max: 1.5 },
  queixo_largura: { rotulo: 'Largura do queixo', grupo: 'Mandíbula e queixo', menos: 'fino', mais: 'largo', max: 1.5 },
  queixo_frente: { rotulo: 'Projeção do queixo', grupo: 'Mandíbula e queixo', menos: 'recuado', mais: 'saliente', max: 1 },
  queixo_altura: { rotulo: 'Altura do queixo', grupo: 'Mandíbula e queixo', menos: 'curto', mais: 'longo', max: 1 },
  nariz_tamanho: { rotulo: 'Tamanho do nariz', grupo: 'Nariz', menos: 'pequeno', mais: 'grande', max: 1 },
  nariz_largura: { rotulo: 'Largura do nariz', grupo: 'Nariz', menos: 'estreito', mais: 'largo', max: 1.5 },
  nariz_comprimento: { rotulo: 'Comprimento do nariz', grupo: 'Nariz', menos: 'curto', mais: 'longo', max: 1 },
  nariz_ponte: { rotulo: 'Ponte nasal', grupo: 'Nariz', menos: 'reta/côncava', mais: 'com osso', max: 1.5 },
  nariz_ponta: { rotulo: 'Ponta do nariz', grupo: 'Nariz', menos: 'pra baixo', mais: 'arrebitada', max: 1.5 },
  nariz_narinas: { rotulo: 'Narinas', grupo: 'Nariz', menos: 'fechadas', mais: 'abertas', max: 1.5 },
  olhos_tamanho: { rotulo: 'Tamanho dos olhos', grupo: 'Olhos', menos: 'pequenos', mais: 'grandes', max: 0.8 },
  olhos_distancia: { rotulo: 'Distância entre os olhos', grupo: 'Olhos', menos: 'juntos', mais: 'afastados', max: 0.8 },
  olhos_altura: { rotulo: 'Altura dos olhos', grupo: 'Olhos', menos: 'baixos', mais: 'altos', max: 0.8 },
  olhos_inclinacao: { rotulo: 'Inclinação dos olhos', grupo: 'Olhos', menos: 'caídos', mais: 'puxados', max: 1 },
  palpebras: { rotulo: 'Pálpebras', grupo: 'Olhos', menos: 'abertas', mais: 'pesadas', max: 1 },
  sobrancelha_altura: { rotulo: 'Altura da sobrancelha', grupo: 'Sobrancelhas', menos: 'baixa', mais: 'alta', max: 1 },
  sobrancelha_angulo: { rotulo: 'Ângulo da sobrancelha', grupo: 'Sobrancelhas', menos: 'caída', mais: 'arqueada', max: 1 },
  boca_largura: { rotulo: 'Largura da boca', grupo: 'Boca', menos: 'estreita', mais: 'larga', max: 1.5 },
  boca_altura: { rotulo: 'Altura da boca', grupo: 'Boca', menos: 'baixa', mais: 'alta', max: 0.8 },
  labio_superior: { rotulo: 'Lábio superior', grupo: 'Boca', menos: 'fino', mais: 'cheio', max: 1.5 },
  labio_inferior: { rotulo: 'Lábio inferior', grupo: 'Boca', menos: 'fino', mais: 'cheio', max: 1.5 },
  orelhas_tamanho: { rotulo: 'Tamanho das orelhas', grupo: 'Orelhas', menos: 'pequenas', mais: 'grandes', max: 1 },
  orelhas_abertura: { rotulo: 'Abertura das orelhas', grupo: 'Orelhas', menos: 'coladas', mais: 'abertas', max: 1.5 },
};
export const IDS_ROSTO = Object.keys(CONTROLES_ROSTO);
export const GRUPOS_ROSTO: GrupoRosto[] = ['Formato', 'Testa', 'Maçãs e bochechas', 'Mandíbula e queixo', 'Nariz', 'Olhos', 'Sobrancelhas', 'Boca', 'Orelhas'];

/**
 * Plausibilidade: a soma dos controles (energia) tem teto — um rosto com tudo no máximo não existe.
 * Se passar, todos encolhem na mesma proporção (o desenho do rosto se mantém).
 */
export const ENERGIA_MAX = 3.2;
export function energiaDoRosto(m: Record<string, number>): number {
  return Math.sqrt(Object.values(m).reduce((s, v) => s + v * v, 0));
}
export function rostoPlausivel(m: Record<string, number>): Record<string, number> {
  const e = energiaDoRosto(m);
  const k = e > ENERGIA_MAX ? ENERGIA_MAX / e : 1;
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(m)) {
    if (!(id in CONTROLES_ROSTO)) continue;
    const n = Math.max(-1, Math.min(1, v * k));
    if (Math.abs(n) > 1e-4) out[id] = Math.round(n * 1000) / 1000;
  }
  return out;
}
