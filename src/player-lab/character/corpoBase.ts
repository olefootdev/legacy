/**
 * QUAL CORPO o jogo veste: o JOHN (corpo comprado) com os Genesis — o padrão de jogador aprovado pelo fundador (05/12).
 * Ele fica fora do git público: o build publicado o recebe do repositório PRIVADO olefootdev/olefoot-arte (publicar.yml
 * copia para public/partida3d/comprado/; licença conferida pelo fundador em 11/12). O corpo livre (MakeHuman) foi
 * reprovado e apagado em 11/12 — não existe mais outro corpo.
 */
export const CORPO_COMPRADO = true;
export const PASTA_CORPO = '/partida3d/comprado/';
export const ARQUIVO_CORPO = { linha: `${PASTA_CORPO}jogador01.glb`, goleiro: `${PASTA_CORPO}jogador01_goleiro.glb` };
/** Peças de pele com textura própria (cabeca, braco, perna, chuteira): `comprado_` no JOHN. */
export const ehPeca = (material: string, peca = ''): boolean => new RegExp(`^comprado_(${peca || '.*'})`, 'i').test(material);
/** Onde a íris está pintada na textura da cabeça (pixels de 1024) e o raio dela. */
export const IRIS_NA_TEXTURA = { e: [462.9, 551.9], d: [551.6, 551.9], raio: 6 };
/** Quanto o corpo sobe pra sola (medida na malha) encostar no gramado. Em metros, × escala. */
export const SOLA = 0;
